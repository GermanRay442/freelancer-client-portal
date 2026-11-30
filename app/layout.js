
import Navbar from "./Navbar";
import "./globals.css";

export const metadata = {
  title: "Freelancer Client Portal",
  description:
    "Manage clients, projects, invoices, and deadlines.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Navbar />
        {children}
      </body>
    </html>
  );
}
