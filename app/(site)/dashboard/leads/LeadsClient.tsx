"use client";

import { useState } from "react";
import { format } from "date-fns";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/Table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Search, Calendar as CalendarIcon, Phone, Mail, User, Users } from "lucide-react";

interface Lead {
    id: string;
    agent_id: string;
    agent_name: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    interest: string | null;
    status: string;
    captured_at: string;
    metadata: any;
}

export function LeadsClient({ initialLeads }: { initialLeads: Lead[] }) {
    const [searchTerm, setSearchTerm] = useState("");

    const filteredLeads = initialLeads.filter(lead => {
        const matchesName = lead.name?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesEmail = lead.email?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesAgent = lead.agent_name?.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesName || matchesEmail || matchesAgent;
    });

    return (
        <Card className="glass-card border-none overflow-hidden">
            <CardHeader className="border-b border-border/40 pb-4 bg-muted/10">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <CardTitle className="text-lg font-medium flex items-center gap-2">
                        <Users className="w-5 h-5 text-primary" />
                        All Captured Leads
                    </CardTitle>
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search names, emails, agents..."
                            className="pl-9 bg-background/50 border-white/10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {filteredLeads.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
                        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                            <Users className="w-6 h-6 opacity-40" />
                        </div>
                        <p>No leads found matching your criteria.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-muted/30">
                                <TableRow className="hover:bg-transparent border-white/10">
                                    <TableHead>Contact</TableHead>
                                    <TableHead>Agent</TableHead>
                                    <TableHead>Scheduled For</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Captured</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredLeads.map((lead) => (
                                    <TableRow key={lead.id} className="border-white/5 hover:bg-muted/10">
                                        <TableCell>
                                            <div className="space-y-1">
                                                <div className="font-medium flex items-center gap-1.5">
                                                    <User className="w-3 h-3 text-muted-foreground" />
                                                    {lead.name || "Unknown"}
                                                </div>
                                                {lead.email && (
                                                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                                        <Mail className="w-3 h-3" />
                                                        {lead.email}
                                                    </div>
                                                )}
                                                {lead.phone && (
                                                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                                        <Phone className="w-3 h-3" />
                                                        {lead.phone}
                                                    </div>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="font-normal bg-background/50">
                                                {lead.agent_name}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col gap-1">
                                                {lead.metadata?.appointment_date ? (
                                                    <div className="text-sm font-medium flex items-center gap-1.5">
                                                        <CalendarIcon className="w-4 h-4 text-primary/80" />
                                                        {format(new Date(lead.metadata.appointment_date), "MMM d, yyyy")}
                                                        {lead.metadata.appointment_time ? ` at ${lead.metadata.appointment_time}` : ""}
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-muted-foreground italic">N/A</span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge 
                                                className={
                                                    lead.status === "appointment" 
                                                        ? "bg-purple-500/10 text-purple-500 hover:bg-purple-500/20" 
                                                        : lead.status === "new"
                                                            ? "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20"
                                                            : "bg-green-500/10 text-green-500 hover:bg-green-500/20"
                                                }
                                            >
                                                {lead.status === "appointment" ? "Appointment" : lead.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground text-sm">
                                            {format(new Date(lead.captured_at), "MMM d, h:mm a")}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
