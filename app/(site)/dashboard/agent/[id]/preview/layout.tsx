// This layout intentionally renders children WITHOUT the dashboard sidebar/header
// so the agent preview page is completely full-screen.
export default function AgentPreviewLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
