import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Mulkiya reader" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
