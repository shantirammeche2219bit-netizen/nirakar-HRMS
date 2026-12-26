import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata = {
  title: "Mosaic HR | People, thoughtfully managed",
  description: "A clear, connected workspace for your people operations.",
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
