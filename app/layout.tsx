import "@/app/globals.css"
import "@/app/styles/prism-custom.css"

export const metadata = {
  title: "Devplex - AI Code Generator",
  description: "AI for Web Developers",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50">{children}</body>
    </html>
  )
}