import "dotenv/config";
import cors from "cors";
import express from "express";
import PDFDocument from "pdfkit";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const app = express();
const port = Number(process.env.API_PORT || 4000);
const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const admin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false } }) : null;
const publicSupabase = url && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;

app.use(cors({ origin: [allowedOrigin, "http://127.0.0.1:3000"] }));
app.use(express.json({ limit: "20mb" }));

function requireService(response) {
  if (!admin) {
    response.status(503).json({ ok: false, message: "Supabase is not configured. Add server environment variables." });
    return false;
  }
  return true;
}

async function authContext(request, response) {
  if (!admin || !publicSupabase) {
    if (process.env.ALLOW_DEMO_API === "true") {
      return { user: { id: "demo-user" }, role: "super_admin", companyId: "demo-company", demo: true };
    }
    response.status(503).json({ ok: false, message: "Supabase is not configured." });
    return null;
  }

  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token) {
    response.status(401).json({ ok: false, message: "Authentication required." });
    return null;
  }

  const { data, error } = await publicSupabase.auth.getUser(token);
  if (error || !data.user) {
    response.status(401).json({ ok: false, message: "Invalid or expired session." });
    return null;
  }

  const companyId = request.headers["x-company-id"];
  if (!companyId) {
    response.status(400).json({ ok: false, message: "Company context is required." });
    return null;
  }

  const { data: membership, error: membershipError } = await admin
    .from("memberships")
    .select("role")
    .eq("user_id", data.user.id)
    .eq("company_id", companyId)
    .maybeSingle();

  if (membershipError || !membership) {
    response.status(403).json({ ok: false, message: "You do not belong to this company." });
    return null;
  }

  return { user: data.user, role: membership.role, companyId };
}

function roleAllowed(context, allowedRoles) {
  return allowedRoles.includes(context.role);
}

const payrollRoles = ["super_admin", "hr_manager"];
const hrRoles = ["super_admin", "hr_manager"];
const moduleSort = {
  employees: "created_at", leave_requests: "created_at", job_openings: "created_at", candidates: "created_at",
  interviews: "created_at", performance_reviews: "created_at", collection_records: "collected_at", collector_assignments: "assigned_at",
  employee_documents: "created_at",
};
const companyReferences = {
  employee_documents: { employee_id: "employees" }, employee_history: { employee_id: "employees" },
  employees: { manager_id: "employees" }, departments: { manager_id: "employees" }, leave_requests: { employee_id: "employees" },
  salary_records: { employee_id: "employees", period_id: "payroll_periods" }, candidates: { opening_id: "job_openings" },
  interviews: { candidate_id: "candidates" }, performance_goals: { employee_id: "employees" }, performance_reviews: { employee_id: "employees" },
  collection_routes: { sector_id: "sectors" }, collector_assignments: { collector_id: "employees", route_id: "collection_routes" },
  collection_records: { collector_id: "employees", route_id: "collection_routes" }, collector_targets: { collector_id: "employees" },
  attendance_corrections: { employee_id: "employees", attendance_id: "attendance_records" },
};

async function checkCompanyReferences(table, companyId, payload) {
  for (const [field, targetTable] of Object.entries(companyReferences[table] || {})) {
    if (!payload[field]) continue;
    const { data, error } = await admin.from(targetTable).select("id").eq("id", payload[field]).eq("company_id", companyId).maybeSingle();
    if (error || !data) return field;
  }
  return null;
}

async function employeeIdForUser(companyId, userId) {
  const { data, error } = await admin.from("employees").select("id").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
  if (error) return null;
  return data?.id || null;
}

function attendanceTimestamp(date, value) {
  if (!value) return null;
  const timestamp = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}T/.test(timestamp) ? timestamp : `${date}T${timestamp}`;
}

function manualSalaryPayload(payload, companyId) {
  const amount = (value) => Math.max(0, Number(value) || 0);
  const component = (key, label) => {
    const raw = payload[key];
    if (Array.isArray(raw)) return raw.map((item) => ({ label: String(item.label || label), amount: amount(item.amount) }));
    const total = amount(raw);
    return total ? [{ label, amount: total }] : [];
  };
  const allowances = component("allowances", "Allowance");
  const deductions = component("deductions", "Deduction");
  const baseSalary = amount(payload.base_salary);
  const bonuses = amount(payload.bonuses);
  const taxes = amount(payload.taxes);
  const allowanceTotal = allowances.reduce((sum, item) => sum + item.amount, 0);
  const deductionTotal = deductions.reduce((sum, item) => sum + item.amount, 0);
  return { company_id: companyId, employee_id: payload.employee_id, period_id: payload.period_id, base_salary: baseSalary, allowances, deductions, bonuses, taxes, net_salary: baseSalary + allowanceTotal + bonuses - deductionTotal - taxes, status: payload.status || "draft" };
}

async function audit(context, action, entityType, entityId, metadata = {}) {
  if (!context || context.demo || !admin) return;
  await admin.from("audit_logs").insert({
    company_id: context.companyId,
    actor_id: context.user.id,
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
  });
}

async function notify(context, userId, title, message, link = null) {
  if (!context || context.demo || !admin) return;
  await admin.from("notifications").insert({
    company_id: context.companyId,
    user_id: userId,
    title,
    message,
    link,
  });
}

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, service: "mosaic-hr-api", supabase: Boolean(admin) });
});

app.post("/api/auth/login", async (request, response) => {
  if (!requireService(response) || !publicSupabase) return;
  const { email, password } = request.body;
  const { data, error } = await publicSupabase.auth.signInWithPassword({ email, password });
  if (error) return response.status(401).json({ ok: false, message: error.message });
  const memberships = await admin.from("memberships").select("company_id, role, companies(name,slug)").eq("user_id", data.user.id);
  response.json({ ok: true, session: data.session, memberships: memberships.data || [] });
});

app.post("/api/auth/reset-password", async (request, response) => {
  if (!publicSupabase) return requireService(response);
  const { email } = request.body;
  const redirectTo = `${process.env.FRONTEND_URL || "http://localhost:3000"}/`;
  const { error } = await publicSupabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.json({ ok: true, message: "Password reset email sent." });
});

app.post("/api/auth/password", async (request, response) => {
  if (!requireService(response) || !publicSupabase) return;
  const { accessToken, password } = request.body;
  if (typeof password !== "string" || password.length < 10) {
    return response.status(400).json({ ok: false, message: "Password must be at least 10 characters." });
  }
  const { data, error } = await publicSupabase.auth.getUser(accessToken);
  if (error || !data.user) return response.status(401).json({ ok: false, message: "Password reset link is invalid or expired." });
  const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, { password });
  if (updateError) return response.status(400).json({ ok: false, message: updateError.message });
  response.json({ ok: true, message: "Password updated. Sign in with your new password." });
});

app.get("/api/context", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  const company = await admin?.from("companies").select("id,name,slug,settings").eq("id", context.companyId).maybeSingle();
  response.json({ ok: true, company: company?.data || null, role: context.role, user: context.user });
});

app.post("/api/auth/logout", (_request, response) => {
  // Supabase access tokens are bearer tokens; clients end the session locally.
  response.json({ ok: true });
});

app.post("/api/companies", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (context.role !== "super_admin") return response.status(403).json({ ok: false, message: "Only a Super Admin can create a company workspace." });
  if (!requireService(response)) return;
  const name = String(request.body.name || "").trim();
  const slug = String(request.body.slug || "").trim().toLowerCase();
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return response.status(400).json({ ok: false, message: "Provide a company name and a lowercase URL slug." });
  const { data: company, error } = await admin.from("companies").insert({ name, slug }).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  const { error: membershipError } = await admin.from("memberships").insert({ company_id: company.id, user_id: context.user.id, role: "super_admin" });
  if (membershipError) {
    await admin.from("companies").delete().eq("id", company.id);
    return response.status(400).json({ ok: false, message: membershipError.message });
  }
  await audit({ ...context, companyId: company.id }, "Created company workspace", "companies", company.id, { name, slug });
  response.status(201).json({ ok: true, data: { ...company, role: "super_admin" } });
});

app.patch("/api/companies/:id", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (context.companyId !== request.params.id || !roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "You cannot update this company." });
  if (!requireService(response)) return;
  const { data: current, error: readError } = await admin.from("companies").select("settings").eq("id", context.companyId).single();
  if (readError) return response.status(400).json({ ok: false, message: readError.message });
  const name = String(request.body.name || "").trim();
  if (!name) return response.status(400).json({ ok: false, message: "Company name is required." });
  const settings = { ...(current.settings || {}), ...(request.body.settings || {}) };
  const { data, error } = await admin.from("companies").update({ name, settings }).eq("id", context.companyId).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, "Updated company settings", "companies", context.companyId, { name, settings });
  response.json({ ok: true, data });
});

app.get("/api/memberships", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "User access is restricted." });
  if (!requireService(response)) return;
  const { data, error } = await admin.from("memberships").select("id,user_id,role").eq("company_id", context.companyId);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  const rows = await Promise.all((data || []).map(async (item) => {
    const { data: authUser } = await admin.auth.admin.getUserById(item.user_id);
    return { ...item, email: authUser?.user?.email || "" };
  }));
  response.json({ ok: true, data: rows });
});

app.post("/api/memberships", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (context.role !== "super_admin") return response.status(403).json({ ok: false, message: "Only a Super Admin can assign company roles." });
  if (!requireService(response)) return;
  const email = String(request.body.email || "").trim().toLowerCase();
  const role = String(request.body.role || "");
  if (!email || !["super_admin", "hr_manager", "department_manager", "employee", "collector"].includes(role)) return response.status(400).json({ ok: false, message: "Provide a valid email and role." });
  const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) return response.status(400).json({ ok: false, message: usersError.message });
  const user = users.users.find((item) => item.email?.toLowerCase() === email);
  if (!user) return response.status(404).json({ ok: false, message: "Create this account in Supabase Auth before assigning a company role." });
  const { data, error } = await admin.from("memberships").insert({ company_id: context.companyId, user_id: user.id, role }).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, "Assigned company role", "memberships", data.id, { email, role });
  response.status(201).json({ ok: true, data: { ...data, email } });
});

app.patch("/api/memberships/:id", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (context.role !== "super_admin") return response.status(403).json({ ok: false, message: "Only a Super Admin can change company roles." });
  if (!requireService(response)) return;
  const role = String(request.body.role || "");
  if (!["super_admin", "hr_manager", "department_manager", "employee", "collector"].includes(role)) return response.status(400).json({ ok: false, message: "Choose a valid company role." });
  const { data: target, error: targetError } = await admin.from("memberships").select("id,user_id,role").eq("id", request.params.id).eq("company_id", context.companyId).single();
  if (targetError) return response.status(404).json({ ok: false, message: "Company membership not found." });
  if (target.role === "super_admin" && role !== "super_admin") {
    const { count } = await admin.from("memberships").select("id", { count: "exact", head: true }).eq("company_id", context.companyId).eq("role", "super_admin");
    if ((count || 0) <= 1) return response.status(409).json({ ok: false, message: "A company must keep at least one Super Admin." });
  }
  const { data, error } = await admin.from("memberships").update({ role }).eq("id", target.id).eq("company_id", context.companyId).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, "Changed company role", "memberships", target.id, { role });
  response.json({ ok: true, data });
});

function moduleRoutes(table, moduleName) {
  app.get(`/api/${moduleName}`, async (request, response) => {
    const context = await authContext(request, response);
    if (!context) return;
    if (moduleName === "payroll" && !roleAllowed(context, payrollRoles)) {
      return response.status(403).json({ ok: false, message: "Payroll access is restricted." });
    }
    if (!requireService(response)) return;
    const selection = moduleName === "leave" ? "*, employees(name,employee_number)" : moduleName === "payroll" ? "*, employees(name,employee_number,position), payroll_periods(name,start_date,end_date)" : "*";
    let query = admin.from(table).select(selection).eq("company_id", context.companyId);
    if (["employee_documents", "employee_history"].includes(table) && request.query.employee_id) {
      const invalidEmployee = await checkCompanyReferences("employee_history", context.companyId, { employee_id: request.query.employee_id });
      if (invalidEmployee) return response.status(404).json({ ok: false, message: "Employee not found." });
      query = query.eq("employee_id", request.query.employee_id);
    }
    if (["employee", "collector"].includes(context.role)) {
      const employeeId = await employeeIdForUser(context.companyId, context.user.id);
      if (!employeeId && ["employees", "employee_documents", "employee_history", "leave_requests", "attendance_records", "performance_goals", "performance_reviews", "collection_records", "collector_assignments", "collector_targets"].includes(table)) {
        return response.status(403).json({ ok: false, message: "Your account is not linked to an employee profile." });
      }
      if (table === "employees") query = query.eq("id", employeeId);
      else if (["employee_documents", "employee_history"].includes(table)) query = query.eq("employee_id", employeeId);
      else if (["leave_requests", "attendance_records", "performance_goals", "performance_reviews"].includes(table)) query = query.eq("employee_id", employeeId);
      else if (["collection_records", "collector_assignments", "collector_targets"].includes(table)) query = query.eq("collector_id", employeeId);
    }
    if (moduleSort[table]) query = query.order(moduleSort[table], { ascending: false });
    const { data, error } = await query;
    if (error) return response.status(400).json({ ok: false, message: error.message });
    response.json({ ok: true, data: data || [] });
  });

  app.post(`/api/${moduleName}`, async (request, response) => {
    const context = await authContext(request, response);
    if (!context) return;
    if (!requireService(response)) return;
    const selfServiceLeave = moduleName === "leave" && ["employee", "collector"].includes(context.role);
    if (!selfServiceLeave && !roleAllowed(context, moduleName === "payroll" ? payrollRoles : hrRoles)) {
      return response.status(403).json({ ok: false, message: "You do not have permission to change this module." });
    }
    let payload = { ...request.body, company_id: context.companyId };
    if (moduleName === "payroll") payload = manualSalaryPayload(request.body, context.companyId);
    if (selfServiceLeave) {
      const { data: employee, error: employeeError } = await admin.from("employees").select("id").eq("company_id", context.companyId).eq("user_id", context.user.id).maybeSingle();
      if (employeeError || !employee) return response.status(403).json({ ok: false, message: "Your account is not linked to an employee profile." });
      payload = { leave_type: request.body.leave_type, start_date: request.body.start_date, end_date: request.body.end_date, employee_id: employee.id, company_id: context.companyId, status: "pending" };
      if (!payload.leave_type || !payload.start_date || !payload.end_date || payload.end_date < payload.start_date) {
        return response.status(400).json({ ok: false, message: "Provide a leave type and valid start and end dates." });
      }
    }
    const invalidReference = await checkCompanyReferences(table, context.companyId, payload);
    if (invalidReference) return response.status(400).json({ ok: false, message: `${invalidReference} must belong to this company.` });
    const { data, error } = await admin.from(table).insert(payload).select().single();
    if (error) return response.status(400).json({ ok: false, message: error.message });
    await audit(context, `Created ${moduleName}`, table, data.id, payload);
    response.status(201).json({ ok: true, data });
  });

  app.patch(`/api/${moduleName}/:id`, async (request, response) => {
    const context = await authContext(request, response);
    if (!context) return;
    if (!requireService(response)) return;
    let mayUpdate = roleAllowed(context, moduleName === "payroll" ? payrollRoles : hrRoles);
    if (moduleName === "leave") {
      const status = request.body.status;
      if (["approved", "rejected"].includes(status)) {
        mayUpdate = roleAllowed(context, ["super_admin", "hr_manager", "department_manager"]);
      } else if (status === "cancelled") {
        mayUpdate = roleAllowed(context, ["super_admin", "hr_manager", "department_manager"]);
        if (!mayUpdate && ["employee", "collector"].includes(context.role)) {
          const { data: employee } = await admin.from("employees").select("id").eq("company_id", context.companyId).eq("user_id", context.user.id).maybeSingle();
          const { data: leave } = await admin.from("leave_requests").select("employee_id,status").eq("company_id", context.companyId).eq("id", request.params.id).maybeSingle();
          mayUpdate = Boolean(employee && leave && leave.employee_id === employee.id && leave.status === "pending");
        }
      } else mayUpdate = false;
    }
    if (!mayUpdate) {
      return response.status(403).json({ ok: false, message: "You do not have permission to change this module." });
    }
    const payload = moduleName === "leave" ? { status: request.body.status, approved_by: context.user.id } : moduleName === "payroll" ? manualSalaryPayload(request.body, context.companyId) : { ...request.body };
    delete payload.company_id;
    const invalidReference = await checkCompanyReferences(table, context.companyId, payload);
    if (invalidReference) return response.status(400).json({ ok: false, message: `${invalidReference} must belong to this company.` });
    let previousEmployee = null;
    if (table === "employees") {
      const { data } = await admin.from("employees").select("*").eq("id", request.params.id).eq("company_id", context.companyId).maybeSingle();
      previousEmployee = data;
    }
    const { data, error } = await admin.from(table).update(payload).eq("id", request.params.id).eq("company_id", context.companyId).select().single();
    if (error) return response.status(400).json({ ok: false, message: error.message });
    if (table === "employees" && previousEmployee) {
      await admin.from("employee_history").insert({ company_id: context.companyId, employee_id: data.id, event_type: "profile_updated", old_value: previousEmployee, new_value: data, actor_id: context.user.id });
    }
    await audit(context, `Updated ${moduleName}`, table, request.params.id, payload);
    response.json({ ok: true, data });
  });

  app.delete(`/api/${moduleName}/:id`, async (request, response) => {
    const context = await authContext(request, response);
    if (!context) return;
    if (!requireService(response)) return;
    if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Insufficient permission." });
    const { error } = await admin.from(table).delete().eq("id", request.params.id).eq("company_id", context.companyId);
    if (error) return response.status(400).json({ ok: false, message: error.message });
    await audit(context, `Deleted ${moduleName}`, table, request.params.id);
    response.json({ ok: true });
  });
}

moduleRoutes("employees", "employees");
moduleRoutes("employee_documents", "employee-documents");
moduleRoutes("employee_history", "employee-history");
moduleRoutes("branches", "branches");
moduleRoutes("departments", "departments");
moduleRoutes("sectors", "sectors");
moduleRoutes("leave_types", "leave-types");
moduleRoutes("leave_requests", "leave");
moduleRoutes("job_openings", "recruitment/jobs");
moduleRoutes("candidates", "recruitment/candidates");
moduleRoutes("interviews", "recruitment/interviews");
moduleRoutes("performance_goals", "performance/goals");
moduleRoutes("performance_reviews", "performance/reviews");
moduleRoutes("collection_routes", "collectors/routes");
moduleRoutes("collector_assignments", "collectors/assignments");
moduleRoutes("collection_records", "collectors/records");
moduleRoutes("collector_targets", "collectors/targets");
moduleRoutes("payroll_periods", "payroll-periods");
moduleRoutes("salary_records", "payroll");

app.post("/api/employees/:id/documents", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Only HR roles can upload employee documents." });
  if (!requireService(response)) return;
  const { data: employee, error: employeeError } = await admin.from("employees").select("id").eq("id", request.params.id).eq("company_id", context.companyId).maybeSingle();
  if (employeeError || !employee) return response.status(404).json({ ok: false, message: "Employee not found." });
  const { fileName, contentType, fileBase64, documentType } = request.body;
  if (!fileName || !fileBase64 || Buffer.byteLength(fileBase64, "base64") > 10 * 1024 * 1024) return response.status(400).json({ ok: false, message: "Upload a document smaller than 10 MB." });
  const safeName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${context.companyId}/${employee.id}/${randomUUID()}-${safeName}`;
  const { error: uploadError } = await admin.storage.from("employee-documents").upload(storagePath, Buffer.from(fileBase64, "base64"), { contentType: contentType || "application/octet-stream", upsert: false });
  if (uploadError) return response.status(400).json({ ok: false, message: uploadError.message });
  const { data, error } = await admin.from("employee_documents").insert({ company_id: context.companyId, employee_id: employee.id, name: fileName, document_type: documentType || "other", storage_path: storagePath }).select().single();
  if (error) {
    await admin.storage.from("employee-documents").remove([storagePath]);
    return response.status(400).json({ ok: false, message: error.message });
  }
  await audit(context, "Uploaded employee document", "employee_documents", data.id, { employeeId: employee.id, documentType });
  response.status(201).json({ ok: true, data });
});

app.get("/api/employee-documents/:id/url", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  const { data: document, error } = await admin.from("employee_documents").select("id,employee_id,storage_path").eq("id", request.params.id).eq("company_id", context.companyId).maybeSingle();
  if (error || !document) return response.status(404).json({ ok: false, message: "Document not found." });
  if (["employee", "collector"].includes(context.role) && await employeeIdForUser(context.companyId, context.user.id) !== document.employee_id) return response.status(403).json({ ok: false, message: "You cannot access this document." });
  if (!roleAllowed(context, [...hrRoles, "employee", "collector"])) return response.status(403).json({ ok: false, message: "You cannot access this document." });
  const { data, error: urlError } = await admin.storage.from("employee-documents").createSignedUrl(document.storage_path, 120);
  if (urlError) return response.status(400).json({ ok: false, message: urlError.message });
  response.json({ ok: true, url: data.signedUrl });
});

app.get("/api/attendance", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  const date = request.query.date;
  let query = admin.from("attendance_records").select("*, employees(name,employee_number,department)").eq("company_id", context.companyId).order("attendance_date", { ascending: false });
  if (["employee", "collector"].includes(context.role)) {
    const employeeId = await employeeIdForUser(context.companyId, context.user.id);
    if (!employeeId) return response.status(403).json({ ok: false, message: "Your account is not linked to an employee profile." });
    query = query.eq("employee_id", employeeId);
  }
  if (date) query = query.eq("attendance_date", date);
  const { data, error } = await query.limit(500);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.json({ ok: true, data: data || [] });
});

app.post("/api/attendance/correction", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  const payload = { ...request.body, company_id: context.companyId, status: "pending", requested_by: context.user.id };
  if (["employee", "collector"].includes(context.role)) {
    payload.employee_id = await employeeIdForUser(context.companyId, context.user.id);
    if (!payload.employee_id) return response.status(403).json({ ok: false, message: "Your account is not linked to an employee profile." });
    delete payload.attendance_id;
  }
  const invalidReference = await checkCompanyReferences("attendance_corrections", context.companyId, payload);
  if (invalidReference) return response.status(400).json({ ok: false, message: `${invalidReference} must belong to this company.` });
  const { data, error } = await admin.from("attendance_corrections").insert(payload).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, "Requested attendance correction", "attendance_corrections", data.id, payload);
  await notify(context, null, "Attendance correction", `A new attendance correction needs review.`, "/attendance");
  response.status(201).json({ ok: true, data });
});

app.patch("/api/attendance/correction/:id", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  if (!roleAllowed(context, ["super_admin", "hr_manager", "department_manager"])) return response.status(403).json({ ok: false, message: "Insufficient permission." });
  const status = request.body.status;
  if (!["approved", "rejected"].includes(status)) return response.status(400).json({ ok: false, message: "Status must be approved or rejected." });
  const { data, error } = await admin.from("attendance_corrections").update({ status, reviewed_by: context.user.id }).eq("id", request.params.id).eq("company_id", context.companyId).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, `Attendance correction ${status}`, "attendance_corrections", data.id);
  response.json({ ok: true, data });
});

app.post("/api/attendance/sync", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Attendance sync is restricted to HR roles." });
  const baseUrl = process.env.ATTENDANCE_API_BASE_URL;
  const apiKey = process.env.ATTENDANCE_API_KEY;
  if (!baseUrl || baseUrl.includes("example") || !apiKey || apiKey.includes("replace")) {
    return response.status(200).json({ ok: false, message: "External attendance API is not configured. Add provider credentials to the backend environment." });
  }
  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/attendance`, { headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } });
    if (!upstream.ok) throw new Error(`Provider returned ${upstream.status}`);
    const records = await upstream.json();
    if (!requireService(response)) return;
    const externalRecords = Array.isArray(records) ? records : records.data || [];
    const { data: companyEmployees, error: employeesError } = await admin.from("employees").select("id,employee_number,email").eq("company_id", context.companyId);
    if (employeesError) throw employeesError;
    const employeeIdMap = new Map();
    const employeeEmailMap = new Map();
    for (const employee of companyEmployees || []) {
      employeeIdMap.set(String(employee.id), employee.id);
      employeeIdMap.set(String(employee.employee_number), employee.id);
      if (employee.email) {
        const email = String(employee.email).trim().toLowerCase();
        employeeEmailMap.set(email, employeeEmailMap.has(email) ? null : employee.id);
      }
    }
    const normalized = externalRecords.map((record) => {
      const externalEmployeeId = record.employee_id || record.employee_number || record.employeeId;
      const matchedEmployeeId = employeeIdMap.get(String(externalEmployeeId))
        || (record.email ? employeeEmailMap.get(String(record.email).trim().toLowerCase()) : null);
      const date = record.attendance_date || record.date;
      return {
      company_id: context.companyId,
      employee_id: matchedEmployeeId,
      attendance_date: date,
      check_in: attendanceTimestamp(date, record.check_in),
      check_out: attendanceTimestamp(date, record.check_out),
      source: "external_api",
      external_record_id: String(record.id || record.external_record_id || ""),
      };
    }).filter((record) => record.employee_id && record.attendance_date);
    const skipped = externalRecords.length - normalized.length;
    if (normalized.length) {
      const { error } = await admin.from("attendance_records").upsert(normalized, { onConflict: "company_id,employee_id,attendance_date" });
      if (error) throw error;
    }
    await audit(context, "Synced external attendance", "attendance_records", null, { count: normalized.length, skipped });
    response.json({ ok: true, message: "Attendance records synchronized.", count: normalized.length, skipped });
  } catch (error) {
    response.status(502).json({ ok: false, message: error.message });
  }
});

app.patch("/api/leave/:id", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  if (!roleAllowed(context, ["super_admin", "hr_manager", "department_manager"]) && request.body.status !== "cancelled") return response.status(403).json({ ok: false, message: "Insufficient permission." });
  const status = request.body.status;
  if (!["approved", "rejected", "cancelled"].includes(status)) return response.status(400).json({ ok: false, message: "Invalid leave status." });
  const { data, error } = await admin.from("leave_requests").update({ status, approved_by: context.user.id }).eq("id", request.params.id).eq("company_id", context.companyId).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, `Leave request ${status}`, "leave_requests", data.id);
  response.json({ ok: true, data });
});

app.post("/api/imports/preview", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Insufficient permission." });
  const { fileName, importType, rows = [] } = request.body;
  if (!["attendance", "employees"].includes(importType) || !Array.isArray(rows) || rows.length > 1000) {
    return response.status(400).json({ ok: false, message: "Choose employee or attendance import and provide at most 1,000 rows." });
  }
  const seen = new Set();
  const preview = rows.slice(0, 1000).map((row, index) => {
    const employeeId = row.employee_id || row.EmployeeID || row["Employee ID"] || "";
    const date = row.date || row.Date || row.attendance_date || "";
    const key = importType === "attendance" ? `${employeeId}:${date}` : String(employeeId);
    const errors = [];
    if (!employeeId) errors.push("Missing employee ID");
    if (importType === "attendance" && !date) errors.push("Missing date");
    if (importType === "employees" && !(row.name || row.Name || row.employee_name)) errors.push("Missing employee name");
    if (seen.has(key)) errors.push(importType === "attendance" ? "Duplicate employee/date" : "Duplicate employee ID");
    seen.add(key);
    return { row: index + 2, employeeId, date, name: row.name || row.Name || "", data: row, valid: errors.length === 0, errors };
  });
  const errorCount = preview.filter((row) => !row.valid).length;
  if (!requireService(response)) return;
  const { data, error } = await admin.from("import_batches").insert({ company_id: context.companyId, import_type: importType, file_name: fileName, status: "preview", total_rows: preview.length, error_count: errorCount, preview, created_by: context.user.id }).select().single();
  if (error) return response.status(400).json({ ok: false, message: error.message });
  await audit(context, "Previewed historical import", "import_batches", data.id, { fileName, importType, totalRows: preview.length, errorCount });
  response.json({ ok: true, data, preview });
});

app.post("/api/imports/:id/commit", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Insufficient permission." });
  if (!requireService(response)) return;
  const batch = await admin.from("import_batches").select("*").eq("id", request.params.id).eq("company_id", context.companyId).single();
  if (batch.error) return response.status(404).json({ ok: false, message: "Import batch not found." });
  if (batch.data.status !== "preview") return response.status(409).json({ ok: false, message: "This import batch has already been processed." });
  if (batch.data.error_count) return response.status(400).json({ ok: false, message: "Resolve preview errors before committing." });
  const sourceRows = batch.data.preview.map((item) => item.data || {});
  let count = 0;
  if (batch.data.import_type === "employees") {
    const records = sourceRows.map((row) => ({
      company_id: context.companyId,
      employee_number: String(row.employee_id || row.EmployeeID || row["Employee ID"] || "").trim(),
      name: String(row.name || row.Name || row.employee_name || "").trim(),
      email: row.email || row.Email || null,
      department: row.department || row.Department || null,
      position: row.position || row.Position || row.title || null,
      joining_date: row.joining_date || row["Joining Date"] || null,
      employment_status: row.employment_status || row.status || "active",
    }));
    const { data, error } = await admin.from("employees").upsert(records, { onConflict: "company_id,employee_number" }).select("id");
    if (error) return response.status(400).json({ ok: false, message: error.message });
    count = data?.length || records.length;
  } else {
    const employeeNumber = (row) => String(row.employee_id || row.EmployeeID || row["Employee ID"] || "").trim();
    const ids = [...new Set(sourceRows.map(employeeNumber))];
    const { data: people, error: peopleError } = await admin.from("employees").select("id,employee_number").eq("company_id", context.companyId).in("employee_number", ids);
    if (peopleError) return response.status(400).json({ ok: false, message: peopleError.message });
    const byNumber = new Map((people || []).map((person) => [person.employee_number, person.id]));
    const missing = ids.filter((id) => !byNumber.has(id));
    if (missing.length) return response.status(400).json({ ok: false, message: `Unknown employee IDs: ${missing.join(", ")}` });
    const records = sourceRows.map((row) => ({
      company_id: context.companyId,
      employee_id: byNumber.get(employeeNumber(row)),
      attendance_date: row.date || row.Date || row.attendance_date,
      check_in: attendanceTimestamp(row.date || row.Date || row.attendance_date, row.check_in || row["Check In"]),
      check_out: attendanceTimestamp(row.date || row.Date || row.attendance_date, row.check_out || row["Check Out"]),
      source: "import",
    }));
    const { data, error } = await admin.from("attendance_records").upsert(records, { onConflict: "company_id,employee_id,attendance_date" }).select("id");
    if (error) return response.status(400).json({ ok: false, message: error.message });
    count = data?.length || records.length;
  }
  await admin.from("import_batches").update({ status: "committed" }).eq("id", request.params.id).eq("company_id", context.companyId);
  await audit(context, "Committed historical import", "import_batches", batch.data.id, { totalRows: count });
  response.json({ ok: true, message: "Import committed.", count });
});

app.get("/api/notifications", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  const { data, error } = await admin.from("notifications").select("*").eq("company_id", context.companyId).or(`user_id.is.null,user_id.eq.${context.user.id}`).order("created_at", { ascending: false }).limit(30);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.json({ ok: true, data: data || [] });
});

app.patch("/api/notifications/:id/read", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!requireService(response)) return;
  const { error } = await admin.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", request.params.id).eq("company_id", context.companyId);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.json({ ok: true });
});

app.get("/api/audit", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Insufficient permission." });
  if (!requireService(response)) return;
  const { data, error } = await admin.from("audit_logs").select("*").eq("company_id", context.companyId).order("created_at", { ascending: false }).limit(200);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.json({ ok: true, data: data || [] });
});

app.get("/api/reports/collector-leaderboard", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (context.role === "employee") return response.status(403).json({ ok: false, message: "Collector reports are restricted." });
  if (!requireService(response)) return;
  let query = admin.from("collection_records").select("collector_id,amount,employees(name,employee_number)").eq("company_id", context.companyId);
  if (context.role === "collector") {
    const employeeId = await employeeIdForUser(context.companyId, context.user.id);
    if (!employeeId) return response.status(403).json({ ok: false, message: "Your account is not linked to a collector profile." });
    query = query.eq("collector_id", employeeId);
  }
  const { data, error } = await query;
  if (error) return response.status(400).json({ ok: false, message: error.message });
  const ranked = new Map();
  for (const record of data || []) {
    const current = ranked.get(record.collector_id) || { collectorId: record.collector_id, name: record.employees?.name, amount: 0 };
    current.amount += Number(record.amount || 0);
    ranked.set(record.collector_id, current);
  }
  response.json({ ok: true, data: [...ranked.values()].sort((a, b) => b.amount - a.amount) });
});

app.get("/api/reports/summary", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Reports are restricted to HR roles." });
  if (!requireService(response)) return;
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const [employeeResult, openingsResult, candidatesResult, reviewsResult, collectionsResult, attendanceResult, leaveResult] = await Promise.all([
    admin.from("employees").select("id", { count: "exact", head: true }).eq("company_id", context.companyId),
    admin.from("job_openings").select("id", { count: "exact", head: true }).eq("company_id", context.companyId).eq("status", "open"),
    admin.from("candidates").select("stage").eq("company_id", context.companyId),
    admin.from("performance_reviews").select("id,status", { count: "exact" }).eq("company_id", context.companyId),
    admin.from("collection_records").select("amount").eq("company_id", context.companyId),
    admin.from("attendance_records").select("attendance_date,status,check_in").eq("company_id", context.companyId).gte("attendance_date", weekStart).lte("attendance_date", today),
    admin.from("leave_requests").select("id,leave_type,start_date,end_date,status,employees(name,employee_number)").eq("company_id", context.companyId).eq("status", "pending").order("created_at", { ascending: false }).limit(5),
  ]);
  const error = [employeeResult, openingsResult, candidatesResult, reviewsResult, collectionsResult, attendanceResult, leaveResult].find((result) => result.error)?.error;
  if (error) return response.status(400).json({ ok: false, message: error.message });
  const stages = {};
  for (const item of candidatesResult.data || []) stages[item.stage] = (stages[item.stage] || 0) + 1;
  const attendanceByDay = new Map();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    attendanceByDay.set(day, { day: new Date(`${day}T12:00:00`).toLocaleDateString("en", { weekday: "short" }), present: 0, away: 0 });
  }
  for (const record of attendanceResult.data || []) {
    const day = attendanceByDay.get(record.attendance_date);
    if (!day) continue;
    if (record.status === "absent" || record.status === "on_leave") day.away += 1;
    else day.present += 1;
  }
  response.json({ ok: true, data: {
    employees: employeeResult.count || 0,
    attendanceToday: (attendanceResult.data || []).filter((item) => item.attendance_date === today && item.status !== "absent").length,
    attendanceByDay: [...attendanceByDay.values()],
    pendingLeave: leaveResult.data || [],
    openPositions: openingsResult.count || 0,
    candidateStages: stages,
    reviewCount: reviewsResult.count || 0,
    reviewCompleted: (reviewsResult.data || []).filter((item) => item.status === "completed").length,
    collectionAmount: (collectionsResult.data || []).reduce((total, item) => total + Number(item.amount || 0), 0),
    collectionCount: collectionsResult.data?.length || 0,
  } });
});

app.post("/api/recruitment/candidates/:id/hire", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Hiring actions require an HR role." });
  if (!requireService(response)) return;
  const { data: candidate, error: candidateError } = await admin.from("candidates").select("*, job_openings(title,department)").eq("id", request.params.id).eq("company_id", context.companyId).single();
  if (candidateError) return response.status(404).json({ ok: false, message: "Candidate not found." });
  const employeeNumber = `CAND-${candidate.id.slice(0, 8).toUpperCase()}`;
  const { data: existing } = await admin.from("employees").select("id").eq("company_id", context.companyId).eq("employee_number", employeeNumber).maybeSingle();
  if (existing) return response.status(409).json({ ok: false, message: "This candidate has already been converted to an employee." });
  const { data: employee, error: employeeError } = await admin.from("employees").insert({
    company_id: context.companyId,
    employee_number: employeeNumber,
    name: candidate.name,
    email: candidate.email,
    department: candidate.job_openings?.department,
    position: candidate.job_openings?.title,
    employment_status: "active",
    joining_date: new Date().toISOString().slice(0, 10),
  }).select().single();
  if (employeeError) return response.status(400).json({ ok: false, message: employeeError.message });
  const { error: updateError } = await admin.from("candidates").update({ stage: "hired" }).eq("id", candidate.id).eq("company_id", context.companyId);
  if (updateError) return response.status(400).json({ ok: false, message: updateError.message });
  await audit(context, "Converted candidate to employee", "employees", employee.id, { candidateId: candidate.id });
  response.status(201).json({ ok: true, data: employee });
});

app.post("/api/recruitment/candidates/:id/resume", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Only HR roles can upload resumes." });
  if (!requireService(response)) return;
  const { data: candidate } = await admin.from("candidates").select("id").eq("id", request.params.id).eq("company_id", context.companyId).maybeSingle();
  if (!candidate) return response.status(404).json({ ok: false, message: "Candidate not found." });
  const { fileName, contentType, fileBase64 } = request.body;
  if (!fileName || !fileBase64 || Buffer.byteLength(fileBase64, "base64") > 10 * 1024 * 1024) return response.status(400).json({ ok: false, message: "Upload a resume smaller than 10 MB." });
  if (!/[.]pdf$/i.test(fileName) && !/[.]docx?$/i.test(fileName)) return response.status(400).json({ ok: false, message: "Resume must be a PDF or Word document." });
  const safeName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${context.companyId}/${candidate.id}/${randomUUID()}-${safeName}`;
  const { error: uploadError } = await admin.storage.from("candidate-resumes").upload(storagePath, Buffer.from(fileBase64, "base64"), { contentType: contentType || "application/octet-stream", upsert: false });
  if (uploadError) return response.status(400).json({ ok: false, message: uploadError.message });
  const { data, error } = await admin.from("candidates").update({ resume_path: storagePath }).eq("id", candidate.id).eq("company_id", context.companyId).select().single();
  if (error) { await admin.storage.from("candidate-resumes").remove([storagePath]); return response.status(400).json({ ok: false, message: error.message }); }
  await audit(context, "Uploaded candidate resume", "candidates", candidate.id, { fileName });
  response.json({ ok: true, data });
});

app.get("/api/recruitment/candidates/:id/resume", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Resume access is restricted to HR roles." });
  if (!requireService(response)) return;
  const { data: candidate, error } = await admin.from("candidates").select("resume_path").eq("id", request.params.id).eq("company_id", context.companyId).maybeSingle();
  if (error || !candidate?.resume_path) return response.status(404).json({ ok: false, message: "Resume not found." });
  const { data, error: urlError } = await admin.storage.from("candidate-resumes").createSignedUrl(candidate.resume_path, 120);
  if (urlError) return response.status(400).json({ ok: false, message: urlError.message });
  response.json({ ok: true, url: data.signedUrl });
});

app.get("/api/reports/export.csv", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, hrRoles)) return response.status(403).json({ ok: false, message: "Report export is restricted to HR roles." });
  if (!requireService(response)) return;
  const moduleName = String(request.query.module || "employees");
  const allowed = new Set(["employees", "attendance_records", "leave_requests", "job_openings", "candidates", "performance_reviews", "collection_records"]);
  if (!allowed.has(moduleName)) return response.status(400).json({ ok: false, message: "Unsupported report module." });
  const { data, error } = await admin.from(moduleName).select("*").eq("company_id", context.companyId).limit(5000);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  const rows = data || [];
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => `"${String(row[header] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n");
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader("Content-Disposition", `attachment; filename="${moduleName}.csv"`);
  response.send(csv);
});

app.get("/api/reports/payroll/:periodId/payslips.pdf", async (request, response) => {
  const context = await authContext(request, response);
  if (!context) return;
  if (!roleAllowed(context, payrollRoles)) {
    return response.status(403).json({ ok: false, message: "Payroll access is restricted." });
  }
  if (!requireService(response)) return;
  const { data, error } = await admin.from("salary_records").select("*, employees(name,employee_number), payroll_periods(name,start_date,end_date)").eq("company_id", context.companyId).eq("period_id", request.params.periodId);
  if (error) return response.status(400).json({ ok: false, message: error.message });
  response.setHeader("Content-Type", "application/pdf");
  response.setHeader("Content-Disposition", `attachment; filename="payslips-${request.params.periodId}.pdf"`);
  const pdf = new PDFDocument({ margin: 48 });
  pdf.pipe(response);
  pdf.fontSize(20).text("Mosaic HR — Payslips", { align: "center" });
  pdf.moveDown();
  for (const record of data || []) {
    pdf.fontSize(12).text(record.employees?.name || "Employee");
    pdf.fontSize(9).text(`Employee ID: ${record.employees?.employee_number || "—"}`);
    pdf.text(`Period: ${record.payroll_periods?.name || "Payroll period"}`);
    pdf.text(`Base salary: ${Number(record.base_salary).toFixed(2)}`);
    pdf.text(`Bonuses: ${Number(record.bonuses).toFixed(2)}`);
    pdf.text(`Taxes: ${Number(record.taxes).toFixed(2)}`);
    pdf.text(`Net salary: ${Number(record.net_salary).toFixed(2)}`);
    pdf.moveDown();
  }
  if (!data?.length) pdf.fontSize(10).text("No payslips are available for this payroll period.");
  pdf.end();
});

app.listen(port, () => {
  console.log(`Mosaic HR API listening on http://localhost:${port}`);
});
