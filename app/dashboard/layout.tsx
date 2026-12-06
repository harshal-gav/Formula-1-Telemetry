import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Paddock Dashboard",
  robots: {
    index: false,
    follow: true,
  },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
