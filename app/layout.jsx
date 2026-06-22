import "./globals.css";

export const metadata = {
  title: "Blog Agent - AI-Powered Blog Post Generator",
  description: "Generate blog posts using the Gemini API with an autonomous agent pipeline",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* <body>{children}</body> */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
