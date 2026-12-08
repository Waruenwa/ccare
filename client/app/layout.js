import Providers from "./providers";

export const metadata = {
  title: "Call Center",
  description: "LINE Agent Inbox",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body style={{ margin: 0 }} suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
