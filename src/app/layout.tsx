import type { Metadata } from "next";
import { ReactQueryProvider } from "@/providers/ReactQueryProvider"
import { ToastContainerGlobal } from "@/components/ToastContainerGlobal";

import "@/styles/globals.css";
import "react-toastify/dist/ReactToastify.css";

export const metadata: Metadata = {
    title: "SME Identidade - Admin",
    description: "Administração de clients, roles e grupos da plataforma de Identidade.",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="pt-BR">
            <body>
                <ReactQueryProvider>
                    {children}
                    <ToastContainerGlobal />
                </ReactQueryProvider>
            </body>
        </html>
    );
}
