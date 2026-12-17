import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./styles.css";
export const metadata = {
  title: "CallSaar — English call notes",
  description: "Turn WhatsApp calls into three English bullets and next steps.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
