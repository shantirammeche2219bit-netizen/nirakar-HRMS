"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, Bell, BriefcaseBusiness,
  Building2, CalendarCheck, CalendarDays, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Clock3, FileSpreadsheet, Filter, Gauge, LayoutDashboard,
  LogOut, Menu, MoreHorizontal, Plus, Search, Settings2, ShieldCheck, Upload,
  UserRound, UsersRound, WalletCards, X, Target, Route, ChartColumnIncreasing,
  CircleAlert, CheckCheck, CircleX, MapPin, ExternalLink, FileText, Sparkles,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import * as XLSX from "xlsx";

const navItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "People", icon: UsersRound },
  { label: "Attendance", icon: CalendarCheck },
  { label: "Leave", icon: CalendarDays },
  { label: "Payroll", icon: WalletCards },
  { label: "Recruitment", icon: BriefcaseBusiness },
  { label: "Performance", icon: Gauge },
  { label: "Collectors", icon: Route },
  { label: "Imports", icon: FileSpreadsheet },
  { label: "Reports", icon: ChartColumnIncreasing },
  { label: "Settings", icon: Settings2 },
];

const pageCopy = {
  Attendance: ["Attendance", "Keep a clear view of who's here, wherever work happens."],
  Leave: ["Leave requests", "Review time off and keep team plans moving."],
  Payroll: ["Payroll", "Compensation data is protected by an additional permission."],
  Recruitment: ["Recruitment", "A thoughtful hiring pipeline, from first look to offer."],
  Performance: ["Performance", "Goals, feedback and growth in one continuous cycle."],
  Collectors: ["Field collections", "Route activity and targets across your collection teams."],
  Imports: ["Data imports", "Bring historical records in with a careful validation pass."],
  Reports: ["Reports & insights", "A dependable picture of people operations."],
  Settings: ["Company settings", "Shape your workspace around how your teams operate."],
};

const moduleViews = {
  Recruitment: {
    jobs: { endpoint: "/api/recruitment/jobs", title: "Job openings", fields: ["title", "department", "location", "employment_type", "description"] },
    candidates: { endpoint: "/api/recruitment/candidates", title: "Candidates", fields: ["name", "email", "phone", "opening_id", "stage", "notes"] },
    interviews: { endpoint: "/api/recruitment/interviews", title: "Interviews", fields: ["candidate_id", "scheduled_at", "mode", "notes"] },
  },
  Performance: {
    goals: { endpoint: "/api/performance/goals", title: "Goals and KPIs", fields: ["employee_id", "title", "kpi", "target", "period", "progress"] },
    reviews: { endpoint: "/api/performance/reviews", title: "Performance reviews", fields: ["employee_id", "period", "self_assessment", "manager_feedback", "rating", "training_needs"] },
  },
  Collectors: {
    routes: { endpoint: "/api/collectors/routes", title: "Collection routes", fields: ["name", "sector_id"] },
    assignments: { endpoint: "/api/collectors/assignments", title: "Customer assignments", fields: ["collector_id", "route_id", "customer_name", "account_number", "outstanding_amount"] },
    records: { endpoint: "/api/collectors/records", title: "Collection records", fields: ["collector_id", "route_id", "customer_name", "account_number", "amount", "receipt_number"] },
    targets: { endpoint: "/api/collectors/targets", title: "Collector targets", fields: ["collector_id", "period_type", "period_start", "target_amount"] },
  },
};

function initialsColor(color) {
  return `avatar avatar-${color || "sage"}`;
}

function StatusPill({ value }) {
  const tone = ["Present", "Approved", "Ready", "Active", "On track", "Paid"].includes(value)
    ? "success"
    : ["Late", "Needs attention", "Pending", "Interview", "On leave"].includes(value)
      ? "warning"
      : ["Rejected", "Overdue"].includes(value) ? "danger" : "neutral";
  return <span className={`status-pill status-${tone}`}><i />{value}</span>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="page-title-row">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      {action && <div className="page-title-action">{action}</div>}
    </div>
  );
}

export default function Home() {
  const [session, setSession] = useState(null);
  const [membership, setMembership] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [resetAccessToken, setResetAccessToken] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [active, setActive] = useState("Overview");
  const [role, setRole] = useState("HR Manager");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCompanyMenu, setShowCompanyMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [importRows, setImportRows] = useState([]);
  const [importMessage, setImportMessage] = useState("");
  const [importType, setImportType] = useState("employees");
  const [importBatchId, setImportBatchId] = useState("");
  const [importFileName, setImportFileName] = useState("");
  const [settingsTab, setSettingsTab] = useState("Company");
  const [liveRows, setLiveRows] = useState(null);
  const [dataError, setDataError] = useState("");
  const [leaveFormOpen, setLeaveFormOpen] = useState(false);
  const [leaveType, setLeaveType] = useState("Annual leave");
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({ employee_number: "", name: "", email: "", department: "", position: "", joining_date: "" });
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [profileDocuments, setProfileDocuments] = useState([]);
  const [profileHistory, setProfileHistory] = useState([]);
  const [documentType, setDocumentType] = useState("identity");
  const [companyFormOpen, setCompanyFormOpen] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [auditRows, setAuditRows] = useState([]);
  const [settingsRows, setSettingsRows] = useState([]);
  const [roleRows, setRoleRows] = useState([]);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState("employee");
  const [settingsFormOpen, setSettingsFormOpen] = useState(false);
  const [settingsRecordName, setSettingsRecordName] = useState("");
  const [workspaceSettings, setWorkspaceSettings] = useState({ industry: "Technology", location: "", timezone: "Asia/Kathmandu", fiscalYear: "April", workingDays: "Monday – Friday" });
  const [overviewStats, setOverviewStats] = useState(null);
  const [overviewEmployees, setOverviewEmployees] = useState([]);
  const [payrollEmployees, setPayrollEmployees] = useState([]);
  const [payrollPeriods, setPayrollPeriods] = useState([]);
  const [payrollFormOpen, setPayrollFormOpen] = useState(false);
  const [periodFormOpen, setPeriodFormOpen] = useState(false);
  const [salaryForm, setSalaryForm] = useState({ employee_id: "", period_id: "", base_salary: "", allowances: "0", deductions: "0", bonuses: "0", taxes: "0" });
  const [periodForm, setPeriodForm] = useState({ name: "", start_date: "", end_date: "" });
  const [moduleTab, setModuleTab] = useState("jobs");
  const [moduleFormOpen, setModuleFormOpen] = useState(false);
  const [moduleValues, setModuleValues] = useState({});
  const [moduleResumeFile, setModuleResumeFile] = useState(null);
  const [moduleOptions, setModuleOptions] = useState({ employees: [], openings: [], candidates: [], routes: [], sectors: [] });

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const recoveryToken = hash.get("type") === "recovery" ? hash.get("access_token") : null;
    if (recoveryToken) {
      setResetAccessToken(recoveryToken);
      window.localStorage.removeItem("mosaic-session");
    }
    try {
      const saved = recoveryToken ? null : JSON.parse(window.localStorage.getItem("mosaic-session") || "null");
      if (saved?.session?.access_token && saved?.membership?.company_id) {
        setSession(saved.session);
        setMembership(saved.membership);
        setRole(saved.membership.role.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
      }
    } catch {
      window.localStorage.removeItem("mosaic-session");
    }
    setAuthReady(true);
  }, []);

  const api = async (path, options = {}) => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        ...(membership?.company_id ? { "x-company-id": membership.company_id } : {}),
        ...options.headers,
      },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "Request failed.");
    return body;
  };

  useEffect(() => {
    if (!session || !membership || ["Overview", "Settings", "Imports", "Reports"].includes(active)) return;
    const paths = { People: "/api/employees", Attendance: "/api/attendance", Leave: "/api/leave", Payroll: "/api/payroll", Recruitment: moduleViews.Recruitment[moduleTab]?.endpoint, Performance: moduleViews.Performance[moduleTab]?.endpoint, Collectors: moduleViews.Collectors[moduleTab]?.endpoint };
    let cancelled = false;
    setLiveRows(null);
    setDataError("");
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}${paths[active]}`, {
      headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id },
    }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Could not load company data.");
      const rows = body.data.map((record) => ({
        ...record,
        recordId: record.id,
        name: record.name || record.title || record.position || record.employees?.name || record.employee_number || record.employee_id || record.customer_name || record.id,
        id: record.employee_number || record.employees?.employee_number || record.id,
        title: record.position || record.leave_type || record.title || record.status || "",
        department: record.department || record.employees?.department || record.stage || record.period || "—",
        status: record.employment_status || record.status || (record.check_in ? "Present" : "Absent"),
        initials: String(record.name || record.employees?.name || record.employee_number || "?").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase(),
      }));
      if (!cancelled) setLiveRows(rows);
    }).catch((error) => { if (!cancelled) setDataError(error.message); });
    if (active === "Payroll") {
      const headers = { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id };
      Promise.all(["/api/employees", "/api/payroll-periods"].map(async (path) => {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}${path}`, { headers });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Could not load payroll options.");
        return body.data || [];
      })).then(([people, periods]) => { if (!cancelled) { setPayrollEmployees(people); setPayrollPeriods(periods); } }).catch((error) => { if (!cancelled) setDataError(error.message); });
    }
    if (["Recruitment", "Performance", "Collectors"].includes(active)) {
      const headers = { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id };
      const lookupPaths = { employees: "/api/employees", openings: "/api/recruitment/jobs", candidates: "/api/recruitment/candidates", routes: "/api/collectors/routes", sectors: "/api/sectors" };
      Promise.all(Object.entries(lookupPaths).map(async ([key, path]) => {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}${path}`, { headers });
        const body = await response.json();
        return [key, response.ok ? body.data || [] : []];
      })).then((entries) => { if (!cancelled) setModuleOptions(Object.fromEntries(entries)); });
    }
    return () => { cancelled = true; };
  }, [active, membership, moduleTab, session]);

  useEffect(() => {
    if (!session || !membership) return;
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/notifications`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.message); if (!cancelled) setNotifications(body.data || []); })
      .catch(() => { if (!cancelled) setNotifications([]); });
    return () => { cancelled = true; };
  }, [membership, session]);

  useEffect(() => {
    if (active !== "Overview" || !session || !membership || !["Super Admin", "HR Manager"].includes(role)) return;
    const headers = { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id };
    Promise.all(["/api/reports/summary", "/api/employees"].map(async (path) => {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}${path}`, { headers });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Could not load dashboard data.");
      return body.data;
    })).then(([summary, people]) => { setOverviewStats(summary); setOverviewEmployees(people || []); }).catch((error) => notify(error.message));
  }, [active, membership, role, session]);

  useEffect(() => {
    if (!session || !membership) return;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/context`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } })
      .then((response) => response.json())
      .then((body) => { if (body.company?.settings) setWorkspaceSettings((current) => ({ ...current, ...body.company.settings })); })
      .catch(() => {});
  }, [membership, session]);

  useEffect(() => {
    if (active !== "Settings" || settingsTab !== "Audit log" || !session || !membership) return;
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/audit`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.message); if (!cancelled) setAuditRows(body.data || []); })
      .catch((error) => notify(error.message));
    return () => { cancelled = true; };
  }, [active, membership, session, settingsTab]);

  useEffect(() => {
    if (active !== "Settings" || settingsTab !== "Roles & access" || !session || !membership) return;
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/memberships`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.message); if (!cancelled) setRoleRows(body.data || []); })
      .catch((error) => { if (!cancelled) notify(error.message); });
    return () => { cancelled = true; };
  }, [active, membership, session, settingsTab]);

  useEffect(() => {
    const resource = { Branches: "branches", Departments: "departments", Sectors: "sectors" }[settingsTab];
    if (active !== "Settings" || !resource || !session || !membership) return;
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/${resource}`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.message); if (!cancelled) setSettingsRows(body.data || []); })
      .catch((error) => { if (!cancelled) notify(error.message); });
    return () => { cancelled = true; };
  }, [active, membership, session, settingsTab]);

  async function signIn(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      if (resetAccessToken) {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/auth/password`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accessToken: resetAccessToken, password: authPassword }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Could not update password.");
        window.history.replaceState(null, "", window.location.pathname);
        setResetAccessToken("");
        setAuthPassword("");
        setAuthError(body.message);
        return;
      }
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authEmail, password: authPassword }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to sign in.");
      if (!body.memberships?.length) throw new Error("Your account is not assigned to a company yet.");
      const saved = { session: body.session, membership: body.memberships[0], memberships: body.memberships };
      window.localStorage.setItem("mosaic-session", JSON.stringify(saved));
      setSession(saved.session);
      setMembership(saved.membership);
      setRole(saved.membership.role.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    try { await api("/api/auth/logout", { method: "POST" }); } catch { /* local sign-out still clears the bearer token */ }
    window.localStorage.removeItem("mosaic-session");
    setSession(null);
    setMembership(null);
    setActive("Overview");
  }

  async function resetPassword() {
    if (!authEmail) return setAuthError("Enter your email address first.");
    setAuthBusy(true);
    setAuthError("");
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/auth/reset-password`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: authEmail }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Could not send reset email.");
      setAuthError("Password reset email sent. Check your inbox.");
    } catch (error) { setAuthError(error.message); }
    finally { setAuthBusy(false); }
  }

  async function submitLeave(event) {
    event.preventDefault();
    try {
      const result = await api("/api/leave", { method: "POST", body: JSON.stringify({ leave_type: leaveType, start_date: leaveStart, end_date: leaveEnd }) });
      setLiveRows((current) => [{ ...result.data, name: session.user.email, title: leaveType, status: "pending", id: result.data.id }, ...(current || [])]);
      setLeaveFormOpen(false);
      notify("Leave request submitted.");
    } catch (error) { notify(error.message); }
  }

  async function resolveLeave(id, status) {
    try {
      const result = await api(`/api/leave/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setLiveRows((current) => current?.map((item) => item.id === id ? { ...item, status: result.data.status } : item));
      notify(`Leave request ${status}.`);
    } catch (error) { notify(error.message); }
  }

  async function submitEmployee(event) {
    event.preventDefault();
    try {
      const result = await api("/api/employees", { method: "POST", body: JSON.stringify(employeeForm) });
      const record = { ...result.data, recordId: result.data.id, id: result.data.employee_number, title: result.data.position, status: result.data.employment_status, initials: result.data.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() };
      setLiveRows((current) => [record, ...(current || [])]);
      setEmployeeForm({ employee_number: "", name: "", email: "", department: "", position: "", joining_date: "" });
      setEmployeeFormOpen(false);
      notify("Employee added.");
    } catch (error) { notify(error.message); }
  }

  async function openEmployeeProfile(person) {
    setSelectedEmployee(person);
    try {
      const id = person.recordId || person.id;
      const [documents, history] = await Promise.all([api(`/api/employee-documents?employee_id=${encodeURIComponent(id)}`), api(`/api/employee-history?employee_id=${encodeURIComponent(id)}`)]);
      setProfileDocuments(documents.data || []);
      setProfileHistory(history.data || []);
    } catch (error) { notify(error.message); }
  }

  async function uploadEmployeeDocument(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.employeeDocument.files?.[0];
    if (!file || !selectedEmployee) return;
    if (file.size > 10 * 1024 * 1024) return notify("Documents must be 10 MB or smaller.");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const result = await api(`/api/employees/${selectedEmployee.recordId || selectedEmployee.id}/documents`, { method: "POST", body: JSON.stringify({ fileName: file.name, contentType: file.type, documentType, fileBase64: btoa(binary) }) });
      setProfileDocuments((current) => [result.data, ...current]);
      form.reset();
      notify("Employee document uploaded.");
    } catch (error) { notify(error.message); }
  }

  async function downloadEmployeeDocument(document) {
    try {
      const result = await api(`/api/employee-documents/${document.id}/url`);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) { notify(error.message); }
  }

  async function submitCompany(event) {
    event.preventDefault();
    try {
      const result = await api("/api/companies", { method: "POST", body: JSON.stringify({ name: companyName, slug: companySlug }) });
      const newMembership = { company_id: result.data.id, role: result.data.role, companies: result.data };
      const saved = JSON.parse(window.localStorage.getItem("mosaic-session") || "{}");
      const memberships = [...(saved.memberships || []), newMembership];
      window.localStorage.setItem("mosaic-session", JSON.stringify({ ...saved, membership: newMembership, memberships }));
      setMembership(newMembership);
      setRole("Super Admin");
      setCompanyFormOpen(false);
      setCompanyName(""); setCompanySlug("");
      notify("Company workspace created.");
    } catch (error) { notify(error.message); }
  }

  async function markNotificationRead(item) {
    try {
      await api(`/api/notifications/${item.id}/read`, { method: "PATCH" });
      setNotifications((current) => current.map((notice) => notice.id === item.id ? { ...notice, read_at: new Date().toISOString() } : notice));
    } catch (error) { notify(error.message); }
  }

  async function saveWorkspaceSettings(event) {
    event.preventDefault();
    try {
      const result = await api(`/api/companies/${membership.company_id}`, { method: "PATCH", body: JSON.stringify({ name: event.currentTarget.elements.companyName.value, settings: workspaceSettings }) });
      const saved = JSON.parse(window.localStorage.getItem("mosaic-session") || "{}");
      const updated = { ...membership, companies: { ...membership.companies, name: result.data.name, settings: result.data.settings } };
      setMembership(updated);
      window.localStorage.setItem("mosaic-session", JSON.stringify({ ...saved, membership: updated, memberships: (saved.memberships || []).map((item) => item.company_id === updated.company_id ? updated : item) }));
      notify("Company settings saved.");
    } catch (error) { notify(error.message); }
  }

  async function addSettingsRecord(event) {
    event.preventDefault();
    const resource = { Branches: "branches", Departments: "departments", Sectors: "sectors" }[settingsTab];
    if (!resource) return;
    try {
      const result = await api(`/api/${resource}`, { method: "POST", body: JSON.stringify({ name: settingsRecordName.trim() }) });
      setSettingsRows((current) => [result.data, ...current]);
      setSettingsRecordName("");
      setSettingsFormOpen(false);
    } catch (error) { notify(error.message); }
  }

  async function removeSettingsRecord(id) {
    const resource = { Branches: "branches", Departments: "departments", Sectors: "sectors" }[settingsTab];
    try {
      await api(`/api/${resource}/${id}`, { method: "DELETE" });
      setSettingsRows((current) => current.filter((item) => item.id !== id));
    } catch (error) { notify(error.message); }
  }

  async function addMember(event) {
    event.preventDefault();
    try {
      const result = await api("/api/memberships", { method: "POST", body: JSON.stringify({ email: memberEmail, role: memberRole }) });
      setRoleRows((current) => [...current, result.data]);
      setMemberEmail("");
    } catch (error) { notify(error.message); }
  }

  async function changeMemberRole(id, nextRole) {
    try {
      const result = await api(`/api/memberships/${id}`, { method: "PATCH", body: JSON.stringify({ role: nextRole }) });
      setRoleRows((current) => current.map((item) => item.id === id ? { ...item, role: result.data.role } : item));
      if (roleRows.find((item) => item.id === id)?.user_id === session.user.id) setRole(nextRole.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
    } catch (error) { notify(error.message); }
  }



  const canViewPayroll = ["Super Admin", "HR Manager"].includes(role);
  const allowed = (label) => {
    if (label === "Payroll") return canViewPayroll;
    if (label === "Settings") return ["Super Admin", "HR Manager"].includes(role);
    if (label === "Collectors") return role !== "Employee";
    return true;
  };

  function notify(message) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  function openPage(label) {
    setActive(label);
    if (label === "Recruitment") setModuleTab("jobs");
    if (label === "Performance") setModuleTab("goals");
    if (label === "Collectors") setModuleTab("routes");
    setMobileOpen(false);
    setShowProfile(false);
    setShowNotifications(false);
  }

  function downloadCsv(rows, filename) {
    if (!rows?.length) return notify("There are no rows to export yet.");
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(","), ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
    notify("Your CSV export is ready.");
  }

  async function syncAttendance() {
    try {
      const body = await api("/api/attendance/sync", { method: "POST" });
      notify(`${body.message || "Attendance sync requested."}${body.skipped ? ` ${body.skipped} unmatched records were skipped.` : ""}`);
      if (body.ok) {
        const response = await api("/api/attendance");
        setLiveRows((response.data || []).map((record) => ({ ...record, recordId: record.id, name: record.employees?.name || "Employee", id: record.employees?.employee_number || record.id, title: "", department: record.employees?.department || "—", status: record.status || (record.check_in ? "Present" : "Absent"), initials: (record.employees?.name || "Employee").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() })));
      }
    } catch (error) {
      notify(error.message);
    }
  }

  async function submitSalary(event) {
    event.preventDefault();
    try {
      const result = await api("/api/payroll", { method: "POST", body: JSON.stringify(salaryForm) });
      setLiveRows((current) => [{ ...result.data, id: result.data.id, name: payrollEmployees.find((person) => person.id === salaryForm.employee_id)?.name || "Employee", status: result.data.status, title: "Manual salary entry" }, ...(current || [])]);
      setSalaryForm({ employee_id: "", period_id: "", base_salary: "", allowances: "0", deductions: "0", bonuses: "0", taxes: "0" });
      setPayrollFormOpen(false);
      notify("Manual payroll record saved.");
    } catch (error) { notify(error.message); }
  }

  async function submitPeriod(event) {
    event.preventDefault();
    try {
      const result = await api("/api/payroll-periods", { method: "POST", body: JSON.stringify(periodForm) });
      setPayrollPeriods((current) => [result.data, ...current]);
      setPeriodForm({ name: "", start_date: "", end_date: "" });
      setPeriodFormOpen(false);
      notify("Payroll period created.");
    } catch (error) { notify(error.message); }
  }

  async function downloadPayslips(periodId) {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/reports/payroll/${periodId}/payslips.pdf`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || "Could not generate payslips."); }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = `payslips-${periodId}.pdf`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) { notify(error.message); }
  }

  async function downloadServerReport(moduleName) {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/reports/export.csv?module=${encodeURIComponent(moduleName)}`, { headers: { Authorization: `Bearer ${session.access_token}`, "x-company-id": membership.company_id } });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || "Could not export this report."); }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = `${moduleName}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) { notify(error.message); }
  }

  async function submitModuleRecord(event) {
    event.preventDefault();
    const config = moduleViews[active]?.[moduleTab];
    if (!config) return;
    try {
      const values = { ...moduleValues };
      for (const [key, fallback] of Object.entries({ period_type: "daily", employment_type: "full_time", stage: "applied", mode: "video" })) if (config.fields.includes(key) && !values[key]) values[key] = fallback;
      const result = await api(config.endpoint, { method: "POST", body: JSON.stringify(values) });
      let record = result.data;
      if (active === "Recruitment" && moduleTab === "candidates" && moduleResumeFile) {
        const bytes = new Uint8Array(await moduleResumeFile.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const uploaded = await api(`/api/recruitment/candidates/${record.id}/resume`, { method: "POST", body: JSON.stringify({ fileName: moduleResumeFile.name, contentType: moduleResumeFile.type, fileBase64: btoa(binary) }) });
        record = uploaded.data;
      }
      const displayName = record.name || record.title || record.customer_name || moduleOptions.employees.find((person) => person.id === record.employee_id || person.id === record.collector_id)?.name || record.id;
      setLiveRows((current) => [{ ...record, id: record.id, name: displayName, title: record.position || record.stage || record.status || config.title, department: record.department || record.period || record.account_number || "—", status: record.status || "Active", initials: displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() }, ...(current || [])]);
      setModuleValues({});
      setModuleResumeFile(null);
      setModuleFormOpen(false);
      notify(`${config.title} saved.`);
    } catch (error) { notify(error.message); }
  }

  async function hireCandidate(candidateId) {
    try {
      const result = await api(`/api/recruitment/candidates/${candidateId}/hire`, { method: "POST" });
      setLiveRows((current) => current?.map((item) => item.id === candidateId ? { ...item, stage: "hired", status: "hired" } : item));
      notify(`${result.data.name} was added to the employee directory.`);
    } catch (error) { notify(error.message); }
  }

  async function downloadCandidateResume(candidateId) {
    try {
      const result = await api(`/api/recruitment/candidates/${candidateId}/resume`);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) { notify(error.message); }
  }

  async function readImport(file) {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setImportRows([]); setImportMessage("Files must be 20 MB or smaller."); return; }
    try {
      setImportFileName(file.name);
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: false, dateNF: "yyyy-mm-dd" });
      const normalized = rows.map((row, index) => ({
        row: index + 2,
        employee_id: row.employee_id || row.EmployeeID || row["Employee ID"] || row.employeeId || "",
        name: row.name || row.Name || row.employee_name || "",
        email: row.email || row.Email || "",
        department: row.department || row.Department || "",
        position: row.position || row.Position || row.title || "",
        joining_date: row.joining_date || row["Joining Date"] || "",
        employment_status: row.employment_status || row.status || "active",
        date: row.date || row.Date || row.attendance_date || "",
        check_in: row.check_in || row["Check In"] || row.checkIn || "",
        check_out: row.check_out || row["Check Out"] || row.checkOut || "",
      }));
      setImportRows(normalized);
      setImportMessage(`${normalized.length} rows loaded from ${file.name}.`);
    } catch {
      setImportRows([]);
      setImportMessage("This file could not be read. Try a CSV or Excel workbook.");
    }
  }

  async function validateImport() {
    try {
      const result = await api("/api/imports/preview", { method: "POST", body: JSON.stringify({ fileName: importFileName, importType, rows: importRows }) });
      setImportBatchId(result.data.id);
      setImportRows(result.preview.map((row) => ({ ...row.data, row: row.row, errors: row.errors, valid: row.valid })));
      setImportMessage(`Validated ${result.preview.length} rows. ${result.data.error_count} need attention.`);
    } catch (error) { setImportMessage(error.message); }
  }

  async function commitImport() {
    try {
      const result = await api(`/api/imports/${importBatchId}/commit`, { method: "POST" });
      setImportMessage(`${result.count} records imported successfully.`);
      setImportBatchId("");
    } catch (error) { setImportMessage(error.message); }
  }

  const makeButton = (text, onClick, Icon = Plus, variant = "primary") => (
    <button className={`button button-${variant}`} onClick={onClick}><Icon size={15} strokeWidth={2.1} />{text}</button>
  );

  const Sidebar = ({ mobile = false }) => (
    <aside className={`sidebar ${mobile ? "sidebar-mobile" : ""}`}>
      <div className="brand-row">
        <div className="brand-mark"><span /><span /><span /><span /></div>
        <div className="brand-name">mosaic<span>.</span><small>PEOPLE PLATFORM</small></div>
        {mobile && <button className="icon-button close-mobile" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18} /></button>}
      </div>
      <button className="workspace-switcher" onClick={() => setShowCompanyMenu(!showCompanyMenu)}>
        <span className="company-mark">{membership?.companies?.name?.slice(0, 1) || "C"}</span><span className="workspace-name">{membership?.companies?.name || "Company workspace"}<small>Workspace</small></span><ChevronDown size={15} />
      </button>
      {showCompanyMenu && <div className="workspace-popover"><b>Switch workspace</b>{(JSON.parse(typeof window !== "undefined" ? window.localStorage.getItem("mosaic-session") || "{}" : "{}").memberships || [membership]).filter(Boolean).map((companyMembership) => <button key={companyMembership.company_id} onClick={() => { setMembership(companyMembership); setRole(companyMembership.role.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())); const saved = JSON.parse(window.localStorage.getItem("mosaic-session") || "{}"); window.localStorage.setItem("mosaic-session", JSON.stringify({ ...saved, membership: companyMembership })); setShowCompanyMenu(false); }}><span className="company-mark">{companyMembership.companies?.name?.slice(0, 1) || "C"}</span>{companyMembership.companies?.name || "Company"}{companyMembership.company_id === membership?.company_id && <Check size={14} />}</button>)}{companyFormOpen && <form className="workspace-create-form" onSubmit={submitCompany}><input required placeholder="Company name" value={companyName} onChange={(event) => setCompanyName(event.target.value)} /><input required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="url-slug" value={companySlug} onChange={(event) => setCompanySlug(event.target.value)} /><button className="button button-primary">Create workspace</button></form>}<button onClick={() => setCompanyFormOpen(!companyFormOpen)}><Plus size={14} />Add company</button></div>}
      <div className="nav-caption">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        {navItems.map(({ label, icon: Icon, count, alert }) => (
          <button key={label} className={`nav-link ${active === label ? "nav-active" : ""}`} onClick={() => openPage(label)}>
            <Icon size={17} strokeWidth={active === label ? 2.2 : 1.8} /><span>{label}</span>
            {count && <span className={`nav-count ${alert ? "count-alert" : ""}`}>{count}</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="trial-note"><div className="trial-icon"><Sparkles size={15} /></div><b>Make room to grow</b><p>Your team has 18 seats left on this plan.</p><button onClick={() => notify("Plan options are coming soon.")}>Explore plans <ArrowRight size={13} /></button><div className="seat-progress"><span /></div></div>
        <button className="help-link" onClick={() => notify("Help center is not connected yet.")}><CircleHelp size={16} />Help & support<ExternalLink size={13} /></button>
        <div className="sidebar-foot">MOSAIC HR <span>v1.0.0</span></div>
      </div>
    </aside>
  );

  function Header() {
    return (
      <header className="topbar">
        <div className="topbar-left"><button className="icon-button menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><b>{active}</b></div></div>
        <div className="topbar-actions">
          <label className="search-field"><Search size={16} /><input aria-label="Search people" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search anything..." /><kbd>⌘ K</kbd></label>
          <span className="topbar-divider" />
          <div className="popover-anchor"><button className={`icon-button notification-button ${showNotifications ? "icon-selected" : ""}`} onClick={() => { setShowNotifications(!showNotifications); setShowProfile(false); }} aria-label="Notifications"><Bell size={18} /><i /></button>
            {showNotifications && <div className="header-popover notification-popover"><div className="popover-heading"><b>Notifications</b><span>{notifications.filter((item) => !item.read_at).length} unread</span></div>{notifications.length ? notifications.map((item) => <button className="notification-item notification-live" key={item.id} onClick={() => markNotificationRead(item)}><span className={`notice-dot ${item.read_at ? "notice-blue" : "notice-amber"}`} /><div><b>{item.title}</b><p>{item.message || new Date(item.created_at).toLocaleString()}</p></div></button>) : <p className="empty-state">No notifications yet.</p>}<button className="popover-footer" onClick={() => setShowNotifications(false)}>Close</button></div>}
          </div>
          <div className="popover-anchor"><button className="profile-trigger" onClick={() => { setShowProfile(!showProfile); setShowNotifications(false); }}><span className="avatar avatar-dark">{(session?.user?.email || "U").slice(0, 1).toUpperCase()}</span><span className="profile-copy"><b>{session?.user?.email || "Account"}</b><small>{role}</small></span><ChevronDown size={14} /></button>
            {showProfile && <div className="header-popover profile-popover"><b className="role-heading">Signed in account</b><div className="role-option">{session?.user?.email}</div><div className="popover-separator" /><button className="role-option" onClick={signOut}><LogOut size={14} /><span>Sign out</span></button></div>}
          </div>
        </div>
      </header>
    );
  }

  function Dashboard() {
    const pendingLeave = overviewStats?.pendingLeave || [];
    return <>
      <PageTitle eyebrow={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase()} title={`Welcome, ${session?.user?.email?.split("@")[0] || "team"}.`} description={`Here's what's happening across ${membership?.companies?.name || "your company"}.`} action={makeButton("Add employee", () => { openPage("People"); setEmployeeFormOpen(true); }, Plus)} />
      <section className="metric-grid" aria-label="Workforce summary">
        <Metric icon={UsersRound} label="Total employees" value={overviewStats?.employees ?? "—"} detail="Company employee directory" tone="green" />
        <Metric icon={CalendarCheck} label="Present today" value={overviewStats?.attendanceToday ?? "—"} detail="From attendance records" tone="blue" />
        <Metric icon={CalendarDays} label="Pending leave" value={pendingLeave.length} detail="Requests awaiting review" tone="orange" />
        <Metric icon={BriefcaseBusiness} label="Open positions" value={overviewStats?.openPositions ?? "—"} detail="From recruitment pipeline" tone="purple" />
      </section>
      <section className="dashboard-grid">
        <div className="panel attendance-panel">
          <div className="panel-heading"><div><div className="eyebrow">TEAM PULSE</div><h2>Attendance overview</h2><p>Daily attendance across the last seven days</p></div></div>
          <div className="chart-legend"><span><i className="legend-present" />Present</span><span><i className="legend-away" />Away</span><button onClick={() => openPage("Attendance")}>View report <ArrowUpRight size={13} /></button></div>
          {overviewStats?.attendanceByDay?.some((item) => item.present || item.away) ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={overviewStats.attendanceByDay} barGap={5} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf0ec" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#929a91", fontSize: 11, fontFamily: "Manrope" }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#a0a69f", fontSize: 10, fontFamily: "Manrope" }} allowDecimals={false} /><Tooltip cursor={{ fill: "#f5f7f4" }} contentStyle={{ border: "1px solid #e8ece7", borderRadius: 9, boxShadow: "0 8px 25px #18261912", fontSize: 12 }} /><Bar dataKey="present" name="Present" fill="#77a88d" radius={[4, 4, 0, 0]} maxBarSize={26} /><Bar dataKey="away" name="Away" fill="#d9e3cf" radius={[4, 4, 0, 0]} maxBarSize={26} /></BarChart></ResponsiveContainer></div> : <p className="empty-state">Attendance will appear after the external provider is connected.</p>}
          <div className="chart-foot"><span>Latest attendance records</span><span>{overviewStats?.employees || 0} employees</span></div>
        </div>
        <div className="panel requests-panel">
          <div className="panel-heading"><div><div className="eyebrow">NEEDS YOUR ATTENTION</div><h2>Leave requests <span className="heading-count">{pendingLeave.length}</span></h2><p>Requests awaiting review.</p></div><button className="icon-button soft-icon" aria-label="View leave requests" onClick={() => openPage("Leave")}><ArrowRight size={16} /></button></div>
          <div className="request-list">{pendingLeave.length ? pendingLeave.map((request) => <div className="request-row" key={request.id}><span className={initialsColor("sage")}>{(request.employees?.name || "Employee").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><div className="request-copy"><b>{request.employees?.name || "Employee"}</b><small>{request.leave_type} · {request.start_date} – {request.end_date}</small></div><StatusPill value={request.status} /></div>) : <p className="empty-state">No pending leave requests.</p>}</div>
          <button className="table-footer" onClick={() => openPage("Leave")}>Review all requests <ArrowRight size={13} /></button>
        </div>
      </section>
      <section className="panel people-panel dashboard-people"><div className="panel-heading"><div><div className="eyebrow">YOUR PEOPLE</div><h2>Employee directory</h2><p>People in this company workspace.</p></div><button className="text-link" onClick={() => openPage("People")}>All people <ArrowRight size={13} /></button></div>
        <div className="table-scroll"><table className="people-table"><thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>LOCATION</th><th>STATUS</th><th /></tr></thead><tbody>{overviewEmployees.slice(0, 4).map((person) => <tr key={person.id}><td><div className="person-cell"><span className={initialsColor("sage")}>{person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><div><b>{person.name}</b><small>{person.position || "Employee"}</small></div></div></td><td>{person.department || "—"}</td><td><span className="location-cell"><MapPin size={12} />{person.location || "—"}</span></td><td><StatusPill value={person.employment_status || "Active"} /></td><td /></tr>)}</tbody></table>{overviewEmployees.length === 0 && <p className="empty-state">No employee records yet.</p>}</div>
        <button className="table-footer" onClick={() => openPage("People")}>View employee directory <ArrowRight size={13} /></button>
      </section>
      <footer className="content-foot"><span>{membership?.companies?.name || "Company"}</span><span>Connected workspace summary</span></footer>
    </>;
  }

  function GenericModule({ label }) {
    const [title, description] = pageCopy[label] || [label, "A clear view of your people operations."];
    const isAttendance = label === "Attendance";
    const isLeave = label === "Leave";
    const isPayroll = label === "Payroll";
    const isSettings = label === "Settings";
    const isImports = label === "Imports";
    const isRecruitment = label === "Recruitment";
    const viewConfig = moduleViews[label]?.[moduleTab];
    const sourceRows = liveRows || [];
    const searchRows = sourceRows.filter((item) => `${item.name} ${item.title} ${item.department} ${item.id}`.toLowerCase().includes(search.toLowerCase()));

    if (isPayroll && !canViewPayroll) return <div className="restricted-state"><div className="restricted-icon"><ShieldCheck size={25} /></div><div className="eyebrow">SENSITIVE INFORMATION</div><h1>Payroll access is restricted</h1><p>Salary records are protected by a dedicated permission. Ask a Super Admin to grant you access.</p><button className="button button-secondary" onClick={() => notify("Access request sent to your Super Admin.")}><ShieldCheck size={15} />Request access</button><div className="permission-note"><LockKeyholeIcon />Only authorized roles can view salary information.</div></div>;

    if (isImports) return <>
      <PageTitle eyebrow="DATA TOOLS" title={title} description={description} />
      <div className="import-layout"><section className="panel import-main"><div className="import-step"><span>01</span><div><b>Upload a file</b><small>Employee records · CSV or Excel up to 20 MB</small></div></div><label className="import-kind">Import type<select value={importType} onChange={(event) => { setImportType(event.target.value); setImportBatchId(""); }}><option value="employees">Employee records</option></select></label>
        <label className="drop-zone"><input type="file" accept=".csv,.xls,.xlsx" onChange={(event) => readImport(event.target.files?.[0])} /><span className="upload-circle"><Upload size={20} /></span><b>Choose a file or drop it here</b><small>CSV, XLS, XLSX · Max 20 MB</small><span className="button button-secondary"><Upload size={14} />Browse files</span></label>
        {importMessage && <div className="import-message"><CheckCheck size={16} />{importMessage}</div>}
        {!!importRows.length && <><div className="import-stats"><span><b>{importRows.length}</b> rows detected</span><span><b>{new Set(importRows.map((row) => row.employee_id).filter(Boolean)).size}</b> unique employee IDs</span><span><b>{importRows.filter((row) => row.valid === false || !row.employee_id || (importType === "attendance" && !row.date)).length}</b> rows need attention</span></div><div className="table-scroll import-table-wrap"><table><thead><tr><th>ROW</th><th>EMPLOYEE ID</th><th>NAME</th>{importType === "attendance" && <><th>DATE</th><th>CHECK IN</th><th>CHECK OUT</th></>}<th>VALIDATION</th></tr></thead><tbody>{importRows.slice(0, 8).map((row) => { const invalid = row.valid === false || !row.employee_id || (importType === "attendance" && !row.date); return <tr key={row.row}><td>{row.row}</td><td>{row.employee_id || "—"}</td><td>{row.name || "—"}</td>{importType === "attendance" && <><td>{row.date || "—"}</td><td>{row.check_in || "—"}</td><td>{row.check_out || "—"}</td></>}<td><StatusPill value={invalid ? (row.errors?.join(", ") || "Missing fields") : "Ready"} /></td></tr>; })}</tbody></table></div>{importBatchId ? <button className="button button-primary" disabled={importRows.some((row) => row.valid === false)} onClick={commitImport}><Check size={15} />Import records</button> : <button className="button button-primary" onClick={validateImport}><Check size={15} />Validate import</button>}</>}
      </section><aside className="panel import-aside"><div className="eyebrow">BEFORE YOU IMPORT</div><h2>A little prep saves a lot of cleanup.</h2><ul className="import-checklist"><li><Check size={14} />Use a unique employee ID for each person</li><li><Check size={14} />Include a name and unique employee ID</li><li><Check size={14} />Use YYYY-MM-DD for joining dates</li><li><Check size={14} />Duplicate IDs and dates will be flagged</li></ul><div className="template-box"><FileSpreadsheet size={18} /><div><b>Need a starting point?</b><small>Download a sample employee template.</small><button onClick={() => downloadCsv([{ employee_id: "EMP-0101", name: "Aditi Rao", email: "aditi@example.com", department: "People", position: "Coordinator", joining_date: "2026-05-21" }], "employee-template.csv")}>Get template <ArrowDownToLine size={13} /></button></div></div><p className="import-privacy"><ShieldCheck size={14} />File contents stay in your browser until you choose to import.</p></aside></div>
    </>;

    if (isSettings && ["Branches", "Departments", "Sectors"].includes(settingsTab)) return <><PageTitle eyebrow="WORKSPACE ADMIN" title={settingsTab} description={`Manage company ${settingsTab.toLowerCase()}.`} action={makeButton(`Add ${settingsTab.slice(0, -1).toLowerCase()}`, () => setSettingsFormOpen(!settingsFormOpen), Plus)} /><div className="settings-tabs">{["Company", "Branches", "Departments", "Sectors", "Roles & access", "Integrations", "Audit log"].map((tab) => <button key={tab} className={settingsTab === tab ? "settings-tab-active" : ""} onClick={() => setSettingsTab(tab)}>{tab}</button>)}</div>{settingsFormOpen && <form className="panel leave-form" onSubmit={addSettingsRecord}><label>{settingsTab.slice(0, -1)} name<input required value={settingsRecordName} onChange={(event) => setSettingsRecordName(event.target.value)} /></label><button className="button button-primary">Save</button></form>}<div className="panel module-panel"><div className="table-scroll"><table className="module-table"><thead><tr><th>NAME</th><th>STATUS</th><th /></tr></thead><tbody>{settingsRows.map((item) => <tr key={item.id}><td>{item.name}</td><td><StatusPill value={item.is_active === false ? "Inactive" : "Active"} /></td><td><button className="row-more" onClick={() => removeSettingsRecord(item.id)} aria-label={`Remove ${item.name}`}><X size={16} /></button></td></tr>)}</tbody></table>{settingsRows.length === 0 && <p className="empty-state">No {settingsTab.toLowerCase()} have been added.</p>}</div></div></>;

    if (isSettings && settingsTab === "Roles & access") return <><PageTitle eyebrow="WORKSPACE ACCESS" title="Roles & access" description="Assign a company role to existing user accounts." /><div className="settings-tabs">{"Company,Branches,Departments,Sectors,Roles & access,Integrations,Audit log".split(",").map((tab) => <button key={tab} className={settingsTab === tab ? "settings-tab-active" : ""} onClick={() => setSettingsTab(tab)}>{tab}</button>)}</div>{role === "Super Admin" && <form className="panel leave-form" onSubmit={addMember}><label>Existing account email<input required type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} /></label><label>Role<select value={memberRole} onChange={(event) => setMemberRole(event.target.value)}><option value="employee">Employee</option><option value="collector">Collector</option><option value="department_manager">Department Manager</option><option value="hr_manager">HR Manager</option><option value="super_admin">Super Admin</option></select></label><button className="button button-primary">Assign role</button></form>}<div className="panel module-panel"><div className="table-scroll"><table className="module-table"><thead><tr><th>ACCOUNT</th><th>ROLE</th></tr></thead><tbody>{roleRows.map((item) => <tr key={item.id}><td>{item.email}</td><td><select aria-label={`Role for ${item.email}`} value={item.role} disabled={role !== "Super Admin"} onChange={(event) => changeMemberRole(item.id, event.target.value)}><option value="super_admin">Super Admin</option><option value="hr_manager">HR Manager</option><option value="department_manager">Department Manager</option><option value="employee">Employee</option><option value="collector">Collector</option></select></td></tr>)}</tbody></table>{roleRows.length === 0 && <p className="empty-state">No company accounts found.</p>}</div></div></>;

    if (isSettings && settingsTab === "Integrations") return <><PageTitle eyebrow="WORKSPACE ADMIN" title="Integrations" description="Manage the server connections used by this workspace." /><div className="settings-tabs">{["Company", "Branches", "Departments", "Sectors", "Roles & access", "Integrations", "Audit log"].map((tab) => <button key={tab} className={settingsTab === tab ? "settings-tab-active" : ""} onClick={() => setSettingsTab(tab)}>{tab}</button>)}</div><section className="panel settings-panel"><div className="settings-section-head"><div><h2>Supabase</h2><p>Connection credentials are managed in the server environment.</p></div><span className="status-pill status-neutral"><i />Server settings</span></div><div className="settings-section-head"><div><h2>NIRAKAR attendance</h2><p>Attendance records are pulled securely from the NIRAKAR integration feed and matched to HRMS employees by email.</p></div><span className={`status-pill ${process.env.NEXT_PUBLIC_ATTENDANCE_CONNECTED === "true" ? "status-success" : "status-neutral"}`}><i />{process.env.NEXT_PUBLIC_ATTENDANCE_CONNECTED === "true" ? "Connected" : "Needs deployment settings"}</span></div></section></>;

    if (isSettings) return <><PageTitle eyebrow="WORKSPACE ADMIN" title={title} description={description} action={settingsTab === "Audit log" ? null : makeButton("Save changes", () => document.getElementById("workspace-settings-form")?.requestSubmit(), Check)} /><div className="settings-tabs">{["Company", "Branches", "Departments", "Sectors", "Roles & access", "Integrations", "Audit log"].map((tab) => <button key={tab} className={settingsTab === tab ? "settings-tab-active" : ""} onClick={() => setSettingsTab(tab)}>{tab}</button>)}</div><section className="panel settings-panel"><div className="settings-section-head"><div><h2>{settingsTab}</h2><p>{settingsTab === "Audit log" ? "A traceable record of important workspace activity." : `Manage ${settingsTab.toLowerCase()} for ${membership?.companies?.name || "this company"}.`}</p></div></div>{settingsTab === "Audit log" ? <AuditList rows={auditRows} /> : <form id="workspace-settings-form" onSubmit={saveWorkspaceSettings} className="settings-fields"><label>Company name<input name="companyName" required defaultValue={membership?.companies?.name || ""} /></label><label>Industry<select value={workspaceSettings.industry} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, industry: event.target.value })}><option>Technology</option><option>Financial services</option><option>Retail</option><option>Healthcare</option></select></label><label>Primary location<input value={workspaceSettings.location} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, location: event.target.value })} /></label><label>Timezone<select value={workspaceSettings.timezone} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, timezone: event.target.value })}><option>Asia/Kathmandu</option><option>UTC</option><option>Asia/Kolkata</option></select></label><label>Financial year starts<select value={workspaceSettings.fiscalYear} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, fiscalYear: event.target.value })}><option>April</option><option>January</option><option>July</option></select></label><label>Default working days<select value={workspaceSettings.workingDays} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, workingDays: event.target.value })}><option>Monday – Friday</option><option>Monday – Saturday</option></select></label></form>}</section><section className="panel security-panel"><div className="security-badge"><ShieldCheck size={18} /></div><div><b>Company data is scoped to this workspace</b><p>Company records are queried with your membership context and protected by row-level security.</p></div><span className="status-pill status-success"><i />Protected</span></section></>;

    if (isLeave) return <><PageTitle eyebrow="TIME AWAY" title={title} description={description} action={<>{makeButton("New request", () => setLeaveFormOpen(!leaveFormOpen), Plus)}</>} />
      {leaveFormOpen && <form className="panel leave-form" onSubmit={submitLeave}><label>Leave type<select value={leaveType} onChange={(event) => setLeaveType(event.target.value)}><option>Annual leave</option><option>Sick leave</option><option>Personal leave</option></select></label><label>Start date<input type="date" required value={leaveStart} onChange={(event) => setLeaveStart(event.target.value)} /></label><label>End date<input type="date" min={leaveStart || undefined} required value={leaveEnd} onChange={(event) => setLeaveEnd(event.target.value)} /></label><button className="button button-primary">Submit request</button></form>}
      {dataError && <div className="auth-message" role="alert">{dataError}</div>}
      <div className="panel module-panel"><div className="module-toolbar"><div><h2>Company leave requests <span className="heading-count">{liveRows?.length || 0}</span></h2><p>Requests are scoped to your company.</p></div></div><LeaveTable rows={liveRows || []} canReview={["Super Admin", "HR Manager", "Department Manager"].includes(role)} onResolve={resolveLeave} /></div>
    </>;

    if (isPayroll) return <><PageTitle eyebrow="MANUAL PAYROLL" title="Payroll" description="Enter salary records for employees and payroll periods." action={<>{makeButton("New salary entry", () => setPayrollFormOpen(!payrollFormOpen), Plus)}{makeButton("New period", () => setPeriodFormOpen(!periodFormOpen), CalendarDays, "secondary")}</>} />
      {dataError && <div className="auth-message" role="alert">{dataError}</div>}
      {periodFormOpen && <form className="panel leave-form" onSubmit={submitPeriod}><label>Period name<input required value={periodForm.name} placeholder="June 2026" onChange={(event) => setPeriodForm({ ...periodForm, name: event.target.value })} /></label><label>Start date<input type="date" required value={periodForm.start_date} onChange={(event) => setPeriodForm({ ...periodForm, start_date: event.target.value })} /></label><label>End date<input type="date" min={periodForm.start_date || undefined} required value={periodForm.end_date} onChange={(event) => setPeriodForm({ ...periodForm, end_date: event.target.value })} /></label><button className="button button-primary">Save period</button></form>}
      {payrollFormOpen && <form className="panel leave-form payroll-form" onSubmit={submitSalary}><label>Employee<select required value={salaryForm.employee_id} onChange={(event) => setSalaryForm({ ...salaryForm, employee_id: event.target.value })}><option value="">Select employee</option>{payrollEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.employee_number}</option>)}</select></label><label>Payroll period<select required value={salaryForm.period_id} onChange={(event) => setSalaryForm({ ...salaryForm, period_id: event.target.value })}><option value="">Select period</option>{payrollPeriods.map((period) => <option key={period.id} value={period.id}>{period.name}</option>)}</select></label>{[["base_salary", "Base salary"], ["allowances", "Allowances"], ["deductions", "Deductions"], ["bonuses", "Bonuses"], ["taxes", "Taxes"]].map(([key, labelText]) => <label key={key}>{labelText}<input type="number" min="0" step="0.01" required={key === "base_salary"} value={salaryForm[key]} onChange={(event) => setSalaryForm({ ...salaryForm, [key]: event.target.value })} /></label>)}<button className="button button-primary">Save salary record</button></form>}
      <div className="panel module-panel"><div className="module-toolbar"><div><h2>Salary records <span className="heading-count">{liveRows?.length || 0}</span></h2><p>Net salary is calculated from the manual salary components.</p></div><button className="button button-secondary compact-button" onClick={() => downloadCsv(liveRows, "payroll.csv")}><ArrowDownToLine size={14} />Export CSV</button></div><SalaryTable rows={liveRows || []} onDownload={downloadPayslips} /></div>
    </>;

    return <>
      <PageTitle eyebrow={isAttendance ? "TIME & PRESENCE" : isRecruitment ? "TALENT PIPELINE" : label.toUpperCase()} title={title} description={description} action={<>{isAttendance && <button className="button button-secondary" onClick={syncAttendance}><Activity size={15} />Sync external API</button>}{label === "People" && makeButton("Add employee", () => setEmployeeFormOpen(!employeeFormOpen))}{["Recruitment", "Collectors", "Performance"].includes(label) && makeButton(`Add ${viewConfig?.title?.replace(/s$/, "") || "record"}`, () => { setModuleValues({}); setModuleFormOpen(!moduleFormOpen); })}{(label === "Attendance" || label === "Reports") && <button className="button button-secondary" onClick={() => downloadCsv(searchRows, `${label.toLowerCase()}-report.csv`)}><ArrowDownToLine size={15} />Export CSV</button>}</>} />
      {label === "People" && employeeFormOpen && <form className="panel leave-form employee-form" onSubmit={submitEmployee}>{[["employee_number", "Employee ID"], ["name", "Full name"], ["email", "Work email"], ["department", "Department"], ["position", "Job position"]].map(([key, labelText]) => <label key={key}>{labelText}<input required={key === "employee_number" || key === "name"} type={key === "email" ? "email" : "text"} value={employeeForm[key]} onChange={(event) => setEmployeeForm({ ...employeeForm, [key]: event.target.value })} /></label>)}<label>Joining date<input type="date" value={employeeForm.joining_date} onChange={(event) => setEmployeeForm({ ...employeeForm, joining_date: event.target.value })} /></label><button className="button button-primary">Save employee</button></form>}
      {viewConfig && <div className="settings-tabs module-tabs">{Object.entries(moduleViews[label]).map(([key, view]) => <button key={key} className={moduleTab === key ? "settings-tab-active" : ""} onClick={() => { setModuleTab(key); setModuleFormOpen(false); }}>{view.title}</button>)}</div>}
      {viewConfig && moduleFormOpen && <form className="panel leave-form module-record-form" onSubmit={submitModuleRecord}>{viewConfig.fields.map((field) => { const labelText = field.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); const options = field === "employee_id" || field === "collector_id" ? moduleOptions.employees : field === "opening_id" ? moduleOptions.openings : field === "candidate_id" ? moduleOptions.candidates : field === "route_id" ? moduleOptions.routes : field === "sector_id" ? moduleOptions.sectors : null; if (options) return <label key={field}>{labelText}<select required value={moduleValues[field] || ""} onChange={(event) => setModuleValues({ ...moduleValues, [field]: event.target.value })}><option value="">Select {labelText.toLowerCase()}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.name || option.title || option.employee_number}</option>)}</select></label>; if (field === "period_type" || field === "employment_type" || field === "stage" || field === "mode") { const choices = field === "period_type" ? ["daily", "weekly", "monthly"] : field === "employment_type" ? ["full_time", "part_time", "contract"] : field === "stage" ? ["applied", "screening", "interview", "offer", "hired", "rejected"] : ["video", "phone", "in_person"]; return <label key={field}>{labelText}<select value={moduleValues[field] || choices[0]} onChange={(event) => setModuleValues({ ...moduleValues, [field]: event.target.value })}>{choices.map((choice) => <option key={choice} value={choice}>{choice.replaceAll("_", " ")}</option>)}</select></label>; } const isLong = ["description", "notes", "self_assessment", "manager_feedback", "training_needs"].includes(field); return <label key={field}>{labelText}{isLong ? <textarea required={field === "description"} rows="3" value={moduleValues[field] || ""} onChange={(event) => setModuleValues({ ...moduleValues, [field]: event.target.value })} /> : <input required={field === "title" || field === "name" || field === "employee_id" || field === "candidate_id" || field === "period" || field === "scheduled_at" || field === "amount" || field === "target_amount"} type={field.includes("date") ? (field === "scheduled_at" ? "datetime-local" : "date") : ["progress", "rating", "target_amount", "outstanding_amount", "amount"].includes(field) ? "number" : "text"} min={["progress", "rating", "target_amount", "outstanding_amount", "amount"].includes(field) ? "0" : undefined} step="any" value={moduleValues[field] || ""} onChange={(event) => setModuleValues({ ...moduleValues, [field]: event.target.value })} />}</label>; })}{active === "Recruitment" && moduleTab === "candidates" && <label>Resume (PDF or Word, up to 10 MB)<input type="file" accept=".pdf,.doc,.docx" onChange={(event) => setModuleResumeFile(event.target.files?.[0] || null)} /></label>}<button className="button button-primary">Save {viewConfig.title.slice(0, -1).toLowerCase()}</button></form>}
      {isAttendance && <div className="external-source-banner"><span className="source-icon"><Activity size={18} /></span><div><b>Attendance source: NIRAKAR attendance</b><p>Sync records from NIRAKAR and match them to HRMS employees by email.</p></div><span className="source-pending"><i />{process.env.NEXT_PUBLIC_ATTENDANCE_CONNECTED === "true" ? "Connected" : "Needs deployment settings"}</span></div>}
      {label === "Collectors" && <div className="collector-summary"><div className="collector-sum-label"><Target size={17} /><span>Recorded collections</span></div><b>{Number(searchRows.reduce((sum, item) => sum + Number(item.amount || 0), 0)).toLocaleString()} <small>{searchRows.length} collection records</small></b><div className="collector-summary-foot"><span>Company collection activity</span><button className="text-link" onClick={() => downloadServerReport("collection_records")}>Export report <ArrowRight size={13} /></button></div></div>}
      {label === "Performance" && <section className="metric-grid performance-metrics"><Metric icon={Gauge} label="Review completion" value={`${overviewStats?.reviewCount ? Math.round((overviewStats.reviewCompleted / overviewStats.reviewCount) * 100) : 0}%`} detail={`${overviewStats?.reviewCompleted || 0} of ${overviewStats?.reviewCount || 0} completed`} tone="green" /><Metric icon={Target} label="Goals created" value={moduleOptions.employees.length ? searchRows.length : 0} detail="Company goal and review records" tone="blue" /><Metric icon={UsersRound} label="Employees in scope" value={overviewStats?.employees || 0} detail="Review cycle population" tone="orange" /></section>}
      {label === "Recruitment" && <div className="recruit-stages"><Stage label="Applied" count={overviewStats?.candidateStages?.applied || 0} color="stage-sage" /><Stage label="Screening" count={overviewStats?.candidateStages?.screening || 0} color="stage-blue" /><Stage label="Interview" count={overviewStats?.candidateStages?.interview || 0} color="stage-orange" /><Stage label="Offer" count={overviewStats?.candidateStages?.offer || 0} color="stage-rose" /></div>}
      {label === "Reports" && <div className="report-shortcuts"><button onClick={() => downloadServerReport("employees")}><UsersRound size={16} />Employee directory <ArrowDownToLine size={14} /></button><button onClick={() => downloadServerReport("attendance_records")}><Activity size={16} />Attendance records <ArrowDownToLine size={14} /></button><button onClick={() => downloadServerReport("job_openings")}><BriefcaseBusiness size={16} />Recruitment openings <ArrowDownToLine size={14} /></button><button onClick={() => downloadServerReport("candidates")}><UsersRound size={16} />Candidate pipeline <ArrowDownToLine size={14} /></button><button onClick={() => downloadServerReport("performance_reviews")}><Gauge size={16} />Performance reviews <ArrowDownToLine size={14} /></button><button onClick={() => downloadServerReport("collection_records")}><Route size={16} />Collector performance <ArrowDownToLine size={14} /></button></div>}
      {dataError && <div className="auth-message" role="alert">{dataError}</div>}
      <div className="panel module-panel"><div className="module-toolbar"><div><h2>{label === "People" ? "All employees" : isAttendance ? "Attendance records" : label === "Collectors" ? "Collector records" : label === "Recruitment" ? "Open positions" : label === "Performance" ? "Performance records" : "Records"} <span className="heading-count">{searchRows.length}</span></h2><p>{label === "People" ? "Your whole team, all in one place." : isAttendance ? "Records received from the external attendance provider." : `${title} for your company.`}</p></div><div className="table-toolbar-actions"><button className="button button-secondary compact-button" onClick={() => document.querySelector(".global-search input")?.focus()}><Filter size={14} />Search</button>{label !== "Attendance" && <button className="button button-secondary compact-button" onClick={() => downloadCsv(searchRows, `${label.toLowerCase()}.csv`)}><ArrowDownToLine size={14} />Export</button>}</div></div>
        {isAttendance ? <AttendanceTable people={searchRows} /> : label === "People" ? <EmployeeTable people={searchRows} onOpen={openEmployeeProfile} /> : label === "Recruitment" && moduleTab === "candidates" ? <CandidateTable rows={searchRows} onHire={hireCandidate} onResume={downloadCandidateResume} /> : <GenericTable rows={searchRows} label={label} onOpen={(name) => notify(`Opening ${name}.`)} />}
        <div className="pagination-row"><span>Showing <b>{searchRows.length}</b> {label.toLowerCase()}</span></div>
      </div>
      <footer className="content-foot"><span>{membership?.companies?.name || "Company"} · Data scoped to this company</span></footer>
    </>;
  }

  if (!authReady) return <main className="auth-screen"><div className="auth-card">Loading workspace…</div></main>;
  if (!session) return (
    <main className="auth-screen">
      <form className="auth-card" onSubmit={signIn}>
        <div className="brand-row"><div className="brand-mark"><span /><span /><span /><span /></div><div className="brand-name">mosaic<span>.</span><small>PEOPLE PLATFORM</small></div></div>
        <div className="eyebrow">SECURE WORKSPACE</div><h1>{resetAccessToken ? "Choose a new password" : "Welcome back"}</h1><p>{resetAccessToken ? "Use at least 10 characters for your new password." : "Sign in with your company account to continue."}</p>
        {!resetAccessToken && <label>Email address<input type="email" autoComplete="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} /></label>}
        <label>{resetAccessToken ? "New password" : "Password"}<input type="password" autoComplete={resetAccessToken ? "new-password" : "current-password"} minLength={resetAccessToken ? 10 : undefined} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} /></label>
        {authError && <div className="auth-message" role="status">{authError}</div>}
        <button className="button button-primary auth-submit" disabled={authBusy}>{authBusy ? "Please wait…" : resetAccessToken ? "Update password" : "Sign in"}</button>
        {!resetAccessToken && <button type="button" className="auth-reset" disabled={authBusy} onClick={resetPassword}>Forgot your password?</button>}
      </form>
    </main>
  );

  return (
    <div className="app-shell">
      <Sidebar />
      {mobileOpen && <div className="mobile-scrim" onClick={() => setMobileOpen(false)}><Sidebar mobile /></div>}
      <div className="main-shell"><Header /><main className="page-content">{active === "Overview" ? <Dashboard /> : <GenericModule key={active} label={active} />}</main></div>
      {selectedEmployee && <div className="profile-backdrop" onClick={() => setSelectedEmployee(null)}><section className="panel employee-profile-dialog" role="dialog" aria-modal="true" aria-label={`${selectedEmployee.name} employee profile`} onClick={(event) => event.stopPropagation()}><button className="profile-close" onClick={() => setSelectedEmployee(null)} aria-label="Close employee profile"><X size={18} /></button><div className="eyebrow">EMPLOYEE PROFILE</div><h2>{selectedEmployee.name}</h2><p>{selectedEmployee.position || selectedEmployee.title || "Employee"} · {selectedEmployee.department || "No department"}</p><dl><div><dt>Employee ID</dt><dd>{selectedEmployee.employee_number || selectedEmployee.id}</dd></div><div><dt>Email</dt><dd>{selectedEmployee.email || "—"}</dd></div><div><dt>Joining date</dt><dd>{selectedEmployee.joining_date || "—"}</dd></div><div><dt>Status</dt><dd>{selectedEmployee.employment_status || selectedEmployee.status}</dd></div></dl><h3>Documents</h3>{["Super Admin", "HR Manager"].includes(role) && <form className="document-upload-form" onSubmit={uploadEmployeeDocument}><input name="employeeDocument" type="file" required /><select value={documentType} onChange={(event) => setDocumentType(event.target.value)}><option value="identity">Identity</option><option value="contract">Contract</option><option value="certificate">Certificate</option><option value="other">Other</option></select><button className="button button-secondary">Upload</button></form>}<ul className="profile-document-list">{profileDocuments.map((document) => <li key={document.id}><span>{document.name} <small>{document.document_type}</small></span><button className="text-link" onClick={() => downloadEmployeeDocument(document)}>Download</button></li>)}</ul>{!profileDocuments.length && <p className="empty-state">No documents stored.</p>}<h3>Employee history</h3><ul className="profile-history-list">{profileHistory.map((item) => <li key={item.id}><b>{item.event_type.replaceAll("_", " ")}</b><time>{new Date(item.created_at).toLocaleString()}</time></li>)}</ul>{!profileHistory.length && <p className="empty-state">No profile changes recorded.</p>}</section></div>}
      {toast && <div className="toast"><span><Check size={15} /></span>{toast}<button onClick={() => setToast("")} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
}

function Metric({ icon: Icon, label, value, detail, trend, tone }) {
  return <article className="metric-card"><div className="metric-top"><span className={`metric-icon metric-${tone}`}><Icon size={17} /></span>{trend && <span className={`metric-trend ${tone === "orange" ? "trend-muted" : ""}`}>{trend}</span>}</div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-detail">{detail}</div></article>;
}

function TimelineItem({ time, title, meta, color }) {
  return <div className="timeline-item"><span className="timeline-time">{time}</span><span className={`timeline-dot dot-${color}`} /><div><b>{title}</b><small>{meta}</small></div></div>;
}

function EmployeeTable({ people, onOpen }) {
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>EMPLOYEE</th><th>EMPLOYEE ID</th><th>DEPARTMENT</th><th>LOCATION</th><th>STATUS</th><th /></tr></thead><tbody>{people.map((person) => <tr key={person.id}><td><button className="person-cell person-button" onClick={() => onOpen(person)}><span className={initialsColor(person.color)}>{person.initials}</span><span><b>{person.name}</b><small>{person.title}</small></span></button></td><td className="id-cell">{person.id}</td><td>{person.department}</td><td>{person.location || "—"}</td><td><StatusPill value={person.status} /></td><td><button className="row-more" onClick={() => onOpen(person)}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table>{people.length === 0 && <p className="empty-state">No employees yet.</p>}</div>;
}

function AttendanceTable({ people, clockedIn }) {
  const showTime = (value) => value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
  const hours = (start, end) => {
    if (!start || !end) return "—";
    const totalMinutes = Math.max(0, Math.round((new Date(end) - new Date(start)) / 60000));
    return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
  };
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>CHECK IN</th><th>CHECK OUT</th><th>HOURS</th><th>STATUS</th><th /></tr></thead><tbody>{people.map((person) => <tr key={person.id}><td><div className="person-cell"><span className={initialsColor(person.color)}>{person.initials}</span><span><b>{person.name}</b><small>{person.id}</small></span></div></td><td>{person.department}</td><td className="time-cell">{showTime(person.check_in)}</td><td className="time-cell">{showTime(person.check_out)}</td><td>{hours(person.check_in, person.check_out)}</td><td><StatusPill value={person.status} /></td><td><button className="row-more" aria-label="Attendance actions"><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table>{people.length === 0 && <p className="empty-state">No attendance records found.</p>}</div>;
}

function GenericTable({ rows, label, onOpen }) {
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>{label === "Collectors" ? "COLLECTOR" : "NAME"}</th><th>{label === "Recruitment" ? "TEAM / LOCATION" : "DETAILS"}</th><th>{label === "Collectors" ? "MONTHLY TARGET" : "ACTIVITY"}</th><th>{label === "Collectors" ? "COLLECTED" : "STATUS"}</th><th>REFERENCE</th><th /></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><button className="person-cell person-button" onClick={() => onOpen(row.name)}><span className={initialsColor(row.color)}>{row.initials}</span><span><b>{row.name}</b><small>{row.title}</small></span></button></td><td>{row.department}</td><td>{row.label === "Collectors" ? row.department : row.department}</td><td>{label === "Collectors" ? <b className="amount-cell">{row.status}</b> : <StatusPill value={row.status} />}</td><td className="id-cell">{row.id}</td><td><button className="row-more" onClick={() => onOpen(row.name)}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div>;
}

function CandidateTable({ rows, onHire, onResume }) {
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>CANDIDATE</th><th>EMAIL</th><th>PHONE</th><th>STAGE</th><th>RESUME</th><th /></tr></thead><tbody>{rows.map((candidate) => <tr key={candidate.id}><td><div className="person-cell"><span className={initialsColor(candidate.color)}>{candidate.initials}</span><span><b>{candidate.name}</b><small>{candidate.title}</small></span></div></td><td>{candidate.email || "—"}</td><td>{candidate.phone || "—"}</td><td><StatusPill value={candidate.stage || candidate.status} /></td><td>{candidate.resume_path ? <button className="text-link" onClick={() => onResume(candidate.id)}>Download</button> : "—"}</td><td>{candidate.stage !== "hired" && <button className="button button-secondary compact-button" onClick={() => onHire(candidate.id)}>Hire</button>}</td></tr>)}</tbody></table>{rows.length === 0 && <p className="empty-state">No candidates yet.</p>}</div>;
}

function LeaveTable({ rows, canReview, onResolve }) {
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>EMPLOYEE</th><th>LEAVE TYPE</th><th>START DATE</th><th>END DATE</th><th>STATUS</th><th /></tr></thead><tbody>{rows.map((request) => <tr key={request.id}><td><div className="person-cell"><span className={initialsColor(request.color)}>{request.initials}</span><span><b>{request.employees?.name || request.name}</b><small>{request.employees?.employee_number || ""}</small></span></div></td><td>{request.leave_type || request.title}</td><td>{request.start_date}</td><td>{request.end_date}</td><td><StatusPill value={request.status} /></td><td>{request.status === "pending" && canReview && <div className="table-actions"><button className="approve-button" aria-label="Approve request" onClick={() => onResolve(request.id, "approved")}><Check size={14} /></button><button className="decline-button" aria-label="Reject request" onClick={() => onResolve(request.id, "rejected")}><X size={14} /></button></div>}{request.status === "pending" && !canReview && <button className="text-link" onClick={() => onResolve(request.id, "cancelled")}>Cancel</button>}</td></tr>)}</tbody></table>{rows.length === 0 && <p className="empty-state">No leave requests yet.</p>}</div>;
}

function SalaryTable({ rows, onDownload }) {
  const total = (items) => (Array.isArray(items) ? items : []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  return <div className="table-scroll"><table className="module-table"><thead><tr><th>EMPLOYEE</th><th>PAYROLL PERIOD</th><th>BASE SALARY</th><th>ALLOWANCES</th><th>DEDUCTIONS + TAX</th><th>NET SALARY</th><th>STATUS</th><th /></tr></thead><tbody>{rows.map((record) => <tr key={record.id}><td><div className="person-cell"><span className={initialsColor(record.color)}>{record.initials || "HR"}</span><span><b>{record.employees?.name || record.name || "Employee"}</b><small>{record.employees?.employee_number || ""}</small></span></div></td><td>{record.payroll_periods?.name || "Payroll period"}</td><td>{Number(record.base_salary || 0).toLocaleString()}</td><td>{total(record.allowances).toLocaleString()}</td><td>{(total(record.deductions) + Number(record.taxes || 0)).toLocaleString()}</td><td><b>{Number(record.net_salary || 0).toLocaleString()}</b></td><td><StatusPill value={record.status || "draft"} /></td><td>{record.period_id && <button className="text-link" onClick={() => onDownload(record.period_id)}>Payslip PDF</button>}</td></tr>)}</tbody></table>{rows.length === 0 && <p className="empty-state">No salary records yet. Create a payroll period, then enter employee salary details.</p>}</div>;
}

function BalanceItem({ label, total, used, percent, color }) {
  return <div className="balance-item"><div><b>{label}</b><span>{total}</span></div><div className="balance-track"><span className={`balance-${color}`} style={{ width: percent }} /></div><small>{used} this year</small></div>;
}

function Stage({ label, count, color }) {
  return <div className={`stage-card ${color}`}><span>{label}</span><b>{count}</b><small>candidates</small></div>;
}

function AuditList({ rows }) {
  return <div className="audit-list">{rows.length ? rows.map((item) => <div className="audit-row" key={item.id}><span className="audit-icon"><Activity size={15} /></span><div><b>{item.action}</b><small>{item.entity_type}{item.entity_id ? ` · ${item.entity_id}` : ""}</small></div><span className="audit-category">{item.entity_type}</span><time>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</time></div>) : <p className="empty-state">No audit activity has been recorded.</p>}</div>;
}

function LockKeyholeIcon() {
  return <ShieldCheck size={14} />;
}
