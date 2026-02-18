import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/Card";
import { CreditCard, Plus, Trash2, Loader2 } from "lucide-react";
import { AddPaymentMethodModal } from "@/components/billing/AddPaymentMethodModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { removePaymentMethod } from "@/lib/actions/agents";
import { toast } from "sonner"; // Or however we handle toasts, but I will stick to console/local state feedback if sonner not available globally

import { cn } from "@/lib/utils";

export function PaymentMethodCard({ isPro, cardLast4, className }: { isPro?: boolean; cardLast4?: string; className?: string }) {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);

    const handleRemoveCard = () => {
        setIsConfirmOpen(true);
    };

    const handleConfirmRemove = async () => {
        setIsConfirmOpen(false);
        try {
            await removePaymentMethod();
            // toast.success("Payment method removed");
        } catch (error) {
            console.error(error);
            // toast.error("Failed to remove payment method");
        } finally {
            setIsRemoving(false);
        }
    };

    if (!isPro) {
        return (
            <>
                <Card className={cn("h-full !border-purple-500/20 shadow-2xl shadow-purple-500/10", className)}>
                    <CardContent className="flex flex-col justify-between h-full items-center text-center pt-6">
                        <div className="flex flex-col items-center pt-4">
                            <div className="h-10 w-10 bg-slate-100 rounded-full flex items-center justify-center mb-3 dark:bg-slate-800">
                                <CreditCard className="h-5 w-5 text-muted-foreground" />
                            </div>
                            <h3 className="text-sm font-bold text-foreground mb-1">No Payment Method</h3>
                            <p className="text-xs text-muted-foreground">Add a card to upgrade to Pro</p>
                        </div>

                        <div className="w-full pt-6">
                            <Button
                                variant="outline"
                                className="w-full border-dashed"
                                onClick={() => setIsModalOpen(true)}
                            >
                                <Plus className="h-3.5 w-3.5 mr-2" /> Add Payment Method
                            </Button>
                        </div>
                    </CardContent>
                </Card>
                <AddPaymentMethodModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
            </>
        );
    }

    return (
        <Card className={cn("h-full !border-purple-500/20 shadow-2xl shadow-purple-500/10", className)}>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium">Payment Method</CardTitle>
                    <p className="text-xs text-muted-foreground font-medium">Current Default</p>
                </div>
            </CardHeader>
            <CardContent>
                <div>
                    <div className="border border-slate-200 rounded-md w-14 h-9 flex items-center justify-center mb-4 bg-white">
                        {/* Mock Visa Logo Style */}
                        <span className="text-primary font-extrabold italic text-sm">VISA</span>
                    </div>

                    <div className="text-sm font-bold text-foreground mb-1">
                        Visa ****** {cardLast4 || '4242'}
                    </div>
                    <div className="text-xs text-muted-foreground font-medium">
                        Expires 08/27
                    </div>
                </div>
            </CardContent>
            <CardFooter className="flex justify-end">
                <Button
                    variant="ghost"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 h-9 px-4 rounded-lg transition-colors"
                    onClick={handleRemoveCard}
                    disabled={isRemoving}
                >
                    {isRemoving ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Trash2 className="h-4 w-4 mr-2" /> Remove</>}
                </Button>
            </CardFooter>

            <ConfirmDialog
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleConfirmRemove}
                title="Remove Payment Method"
                description="Are you sure you want to remove your payment method? This will downgrade you to the free plan immediately."
                variant="danger"
                confirmText="Remove & Downgrade"
                isLoading={isRemoving}
            />
        </Card>
    );
}
