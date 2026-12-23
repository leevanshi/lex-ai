import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGetMySubscriptionQueryOptions,
  getGetSubscriptionPlansQueryOptions,
  getGetDashboardStatsQueryKey,
  getGetMeQueryKey,
  useUpgradeSubscription,
  useCancelSubscription,
  useGetDashboardStats,
} from "@workspace/api-client-react";
import { format } from "date-fns";
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Zap,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/lexai/PageHeader";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export default function Subscription() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: subscription, isLoading: isSubLoading } = useQuery(
    getGetMySubscriptionQueryOptions()
  );
  const { data: plans, isLoading: isPlansLoading } = useQuery(
    getGetSubscriptionPlansQueryOptions()
  );
  const { data: stats, isLoading: isStatsLoading } = useGetDashboardStats();

  const upgradeMutation = useUpgradeSubscription();
  const cancelMutation = useCancelSubscription();

  const handleUpgrade = async (planId: any) => {
    try {
      await upgradeMutation.mutateAsync({
        data: { plan: planId },
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetMySubscriptionQueryOptions().queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: getGetDashboardStatsQueryKey(),
        }),
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ]);

      toast({
        title: "Subscription Updated",
        description: `You have successfully changed to the ${planId} plan.`,
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to update subscription. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleCancel = async () => {
    try {
      await cancelMutation.mutateAsync();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getGetMySubscriptionQueryOptions().queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: getGetDashboardStatsQueryKey(),
        }),
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ]);

      toast({
        title: "Subscription Cancelled",
        description: "Your subscription will end at the current billing period.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to cancel subscription.",
        variant: "destructive",
      });
    }
  };

  const currentPlanId = subscription?.plan || "free";
  const usagePercentage = stats?.planLimits?.limit
    ? Math.min(100, ((stats.planLimits.used || 0) / stats.planLimits.limit) * 100)
    : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      <PageHeader
        eyebrow="Billing & Usage"
        eyebrowIcon={<CreditCard className="w-3 h-3" />}
        title="Subscription"
        serifTitle
        description="Manage your active plan tier, monthly document quota, and billing preferences."
      />

      <div className="grid md:grid-cols-3 gap-6">
        {/* Current Plan Overview */}
        <Card className="md:col-span-2 border-slate-200/90 bg-white shadow-xs overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500" />
          <CardHeader className="bg-slate-50/70 border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-semibold text-slate-950">
              Current Plan Overview
            </CardTitle>
            <CardDescription className="text-xs">
              Real-time plan status and monthly drafting quota.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {isSubLoading || isStatsLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-8 w-1/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : (
              <div className="space-y-7">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="font-serif text-3xl font-medium text-slate-950 capitalize">
                        {currentPlanId} Plan
                      </h2>
                      <StatusBadge status={subscription?.status || "active"} />
                    </div>
                    {subscription?.currentPeriodEnd && (
                      <p className="text-xs sm:text-sm text-slate-500">
                        {subscription?.cancelAtPeriodEnd
                          ? `Cancels on ${format(new Date(subscription.currentPeriodEnd), "MMM d, yyyy")}`
                          : `Renews on ${format(new Date(subscription.currentPeriodEnd), "MMM d, yyyy")}`}
                      </p>
                    )}
                  </div>

                  {currentPlanId !== "free" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50 border-slate-200 bg-white"
                      onClick={handleCancel}
                      disabled={
                        subscription?.cancelAtPeriodEnd || cancelMutation.isPending
                      }
                    >
                      {subscription?.cancelAtPeriodEnd
                        ? "Cancellation Pending"
                        : "Cancel Plan"}
                    </Button>
                  )}
                </div>

                <div className="pt-5 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900">
                      Monthly Document Usage
                    </span>
                    <span className="text-sm font-mono font-medium text-slate-700">
                      {stats?.planLimits?.used || 0} /{" "}
                      {stats?.planLimits?.limit
                        ? stats.planLimits.limit
                        : "Unlimited"}
                    </span>
                  </div>
                  <Progress
                    value={stats?.planLimits?.limit ? usagePercentage : 100}
                    className={cn(
                      "h-2.5",
                      usagePercentage > 90 &&
                        "bg-red-100 [&>div]:bg-red-500",
                      !stats?.planLimits?.limit &&
                        "bg-emerald-100 [&>div]:bg-emerald-500"
                    )}
                  />
                  {usagePercentage > 90 && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      You are approaching your monthly document limit. Upgrade to generate more.
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payment Method */}
        <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden flex flex-col">
          <CardHeader className="bg-slate-50/70 border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-semibold text-slate-950">
              Payment Method
            </CardTitle>
            <CardDescription className="text-xs">
              Card used for recurring billing.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 flex-1 flex flex-col justify-center">
            {currentPlanId === "free" ? (
              <div className="flex flex-col items-center justify-center text-center py-4 space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <p className="text-xs text-slate-500 leading-relaxed max-w-[220px]">
                  No payment method on file. A card is added when you upgrade to a paid tier.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3.5 border border-slate-200 rounded-xl bg-slate-50/70">
                  <div className="w-11 h-7 bg-white rounded border border-slate-200 flex items-center justify-center text-[10px] font-mono font-bold text-slate-700 shadow-2xs">
                    DEMO
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Preview Billing Mode
                    </p>
                    <p className="text-xs text-slate-500">
                      No live card charged during evaluation
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full text-xs bg-white h-9"
                  onClick={() =>
                    toast({
                      title: "Demo billing mode",
                      description:
                        "Plan changes work immediately without a payment processor connected yet.",
                    })
                  }
                >
                  Billing Information
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Plans Grid */}
      <div className="space-y-5 pt-2">
        <div>
          <h2 className="font-serif text-2xl font-medium tracking-tight text-slate-950">
            Available Plans
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Compare features and switch plans at any time.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {isPlansLoading
            ? Array(3)
                .fill(0)
                .map((_, i) => <Skeleton key={i} className="h-96 rounded-2xl" />)
            : plans?.map((plan, idx) => {
                const isCurrentPlan = currentPlanId === plan.id;
                const isPro = plan.id === "pro";
                const isDowngrade =
                  (currentPlanId === "enterprise" && plan.id !== "enterprise") ||
                  (currentPlanId === "pro" && plan.id === "free");

                return (
                  <motion.div
                    key={plan.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="h-full"
                  >
                    <Card
                      className={cn(
                        "h-full relative flex flex-col border transition-all",
                        isPro && !isCurrentPlan
                          ? "bg-slate-950 text-white border-slate-800 shadow-xl"
                          : isCurrentPlan
                            ? "bg-white border-indigo-500 shadow-md ring-2 ring-indigo-500/15"
                            : "bg-white border-slate-200/90 shadow-xs"
                      )}
                    >
                      {isCurrentPlan && (
                        <div className="absolute -top-3 left-6 bg-indigo-600 text-white px-3 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase shadow-xs">
                          Current Plan
                        </div>
                      )}
                      {!isCurrentPlan && isPro && (
                        <div className="absolute -top-3 left-6 bg-indigo-500 text-white px-3 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase inline-flex items-center gap-1 shadow-xs">
                          <Sparkles className="w-3 h-3" /> Recommended
                        </div>
                      )}

                      <CardHeader className="pb-4 pt-6">
                        <CardTitle
                          className={cn(
                            "text-lg font-semibold capitalize",
                            isPro && !isCurrentPlan
                              ? "text-white"
                              : "text-slate-950"
                          )}
                        >
                          {plan.name}
                        </CardTitle>
                        <CardDescription
                          className={
                            isPro && !isCurrentPlan
                              ? "text-slate-400"
                              : "text-slate-500"
                          }
                        >
                          {plan.documentsPerMonth
                            ? `${plan.documentsPerMonth} docs / month`
                            : "Unlimited documents"}
                        </CardDescription>
                        <div className="mt-4 flex items-baseline gap-1">
                          <span
                            className={cn(
                              "text-4xl font-semibold tracking-tight",
                              isPro && !isCurrentPlan
                                ? "text-white"
                                : "text-slate-950"
                            )}
                          >
                            ${plan.price}
                          </span>
                          <span
                            className={cn(
                              "text-sm",
                              isPro && !isCurrentPlan
                                ? "text-slate-400"
                                : "text-slate-500"
                            )}
                          >
                            /{plan.interval}
                          </span>
                        </div>
                      </CardHeader>

                      <CardContent className="flex-1">
                        <ul className="space-y-2.5 text-sm">
                          {plan.features?.map((feature: string, i: number) => (
                            <li
                              key={i}
                              className={cn(
                                "flex gap-2.5 items-start",
                                isPro && !isCurrentPlan
                                  ? "text-slate-300"
                                  : "text-slate-600"
                              )}
                            >
                              <CheckCircle2
                                className={cn(
                                  "w-4 h-4 shrink-0 mt-0.5",
                                  isPro && !isCurrentPlan
                                    ? "text-indigo-400"
                                    : "text-emerald-600"
                                )}
                              />
                              <span>{feature}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>

                      <CardFooter className="pt-2">
                        <Button
                          className={cn(
                            "w-full gap-2",
                            isPro && !isCurrentPlan
                              ? "bg-indigo-600 hover:bg-indigo-500 text-white border-0"
                              : !isCurrentPlan && !isDowngrade
                                ? "bg-slate-950 hover:bg-slate-800 text-white"
                                : ""
                          )}
                          variant={
                            isCurrentPlan
                              ? "outline"
                              : isPro
                                ? "default"
                                : isDowngrade
                                  ? "outline"
                                  : "default"
                          }
                          disabled={isCurrentPlan || upgradeMutation.isPending}
                          onClick={() => handleUpgrade(plan.id)}
                        >
                          {isCurrentPlan ? (
                            "Current Plan"
                          ) : isDowngrade ? (
                            "Downgrade"
                          ) : (
                            <>
                              Upgrade to {plan.name}
                              <Zap className="w-4 h-4" />
                            </>
                          )}
                        </Button>
                      </CardFooter>
                    </Card>
                  </motion.div>
                );
              })}
        </div>
      </div>
    </div>
  );
}
