import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGetMySubscriptionQueryOptions,
  getListDocumentsQueryKey,
  getGetRecentDocumentsQueryKey,
  getGetDashboardStatsQueryKey,
  useGetDocumentTypes,
  useCreateDocument,
} from "@workspace/api-client-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import {
  FileText,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Sparkles,
  CalendarIcon,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { AiOrb } from "@/components/lexai/AiOrb";
import { motion, AnimatePresence } from "framer-motion";

const GENERATION_STEPS = [
  "Preparing legal context...",
  "Analysing agreement parameters...",
  "Drafting tailored clauses...",
  "Reviewing legal structure...",
  "Finalising document...",
];

const WIZARD_STEPS = [
  { id: 1, label: "Template" },
  { id: 2, label: "Details" },
  { id: 3, label: "Review & Draft" },
];

export default function DocumentWizard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedType, setSelectedType] = useState<any>(null);
  const [genStepIdx, setGenStepIdx] = useState(0);

  const { data: types, isLoading: isTypesLoading } = useGetDocumentTypes();
  const { data: subscription } = useQuery(getGetMySubscriptionQueryOptions());
  const createDocument = useCreateDocument();

  const formSchema = z.object({
    title: z.string().min(1, "Document title is required"),
    ...(selectedType?.questions || []).reduce((acc: any, q: any) => {
      let schema: any = z.string();
      if (q.required) {
        schema = schema.min(1, "This field is required");
      } else {
        schema = schema.optional();
      }
      acc[q.id] = schema;
      return acc;
    }, {}),
  });

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      ...(selectedType?.questions || []).reduce((acc: any, q: any) => {
        acc[q.id] = "";
        return acc;
      }, {}),
    },
  });

  const handleTypeSelect = (type: any) => {
    const savedCompany =
      localStorage.getItem("lexai_company_name")?.trim() || "";
    const savedJurisdiction =
      localStorage.getItem("lexai_default_jurisdiction")?.trim() || "";
    const companyFieldIds = new Set([
      "companyName",
      "employerName",
      "disclosingParty",
      "serviceProvider",
      "assignee",
    ]);

    setSelectedType(type);
    form.reset({
      title: `${type.name} - ${format(new Date(), "MMM d, yyyy")}`,
      ...(type.questions || []).reduce((acc: any, q: any) => {
        if (savedCompany && companyFieldIds.has(q.id)) {
          acc[q.id] = savedCompany;
        } else if (savedJurisdiction && q.id === "state") {
          acc[q.id] = savedJurisdiction;
        } else {
          acc[q.id] = "";
        }
        return acc;
      }, {}),
    });
    setStep(2);
  };

  const onSubmit = async (values: any) => {
    if (step === 2) {
      setStep(3);
      return;
    }

    if (step === 3) {
      try {
        const { title, ...answers } = values;
        const result = await createDocument.mutateAsync({
          data: {
            title,
            type: selectedType.id,
            answers,
          },
        });

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() }),
          queryClient.invalidateQueries({
            queryKey: getGetRecentDocumentsQueryKey(),
          }),
          queryClient.invalidateQueries({
            queryKey: getGetDashboardStatsQueryKey(),
          }),
        ]);

        toast({
          title: "Document generated",
          description: "Your document has been successfully created.",
        });

        setLocation(`/documents/${result.id}`);
      } catch (err: any) {
        toast({
          title: "Error",
          description:
            err?.data?.error ||
            (err instanceof Error ? err.message : null) ||
            "Failed to generate document. Please try again.",
          variant: "destructive",
        });
      }
    }
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (createDocument.isPending) {
      setGenStepIdx(0);
      interval = setInterval(() => {
        setGenStepIdx((prev) =>
          prev < GENERATION_STEPS.length - 1 ? prev + 1 : prev
        );
      }, 1400);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [createDocument.isPending]);

  const userPlan = subscription?.plan || "free";

  const canAccessPlan = (requiredPlan: string) => {
    if (requiredPlan === "free") return true;
    if (requiredPlan === "pro" && (userPlan === "pro" || userPlan === "enterprise"))
      return true;
    if (requiredPlan === "enterprise" && userPlan === "enterprise") return true;
    return false;
  };

  const currentValues = form.watch();

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-slate-500 hover:text-slate-900 -ml-2.5 h-8 px-2.5"
          onClick={() =>
            step > 1 ? setStep((step - 1) as any) : setLocation("/documents")
          }
        >
          <ArrowLeft className="w-4 h-4" />
          {step > 1 ? "Back" : "Documents"}
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-xs font-medium mb-2">
              <Sparkles className="w-3 h-3" />
              Guided Legal Drafting
            </div>
            <h1 className="font-serif text-3xl sm:text-[34px] font-medium tracking-tight text-slate-950">
              {step === 1 && "Choose Document Template"}
              {step === 2 && `Customize ${selectedType?.name}`}
              {step === 3 && "Review & Generate Draft"}
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-500 mt-1">
              {step === 1 &&
                "Select a structured legal agreement template tailored to your plan."}
              {step === 2 &&
                "Answer the parameters below so LexAI can draft accurate clauses."}
              {step === 3 &&
                "Confirm your document inputs before generating the final draft."}
            </p>
          </div>
        </div>
      </div>

      {/* Stepper */}
      <div className="rounded-xl bg-white border border-slate-200/90 p-3 sm:p-4 shadow-xs">
        <div className="grid grid-cols-3 gap-2">
          {WIZARD_STEPS.map((item) => {
            const isActive = step === item.id;
            const isDone = step > item.id;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors",
                  isActive
                    ? "bg-indigo-50/80 border-indigo-200 text-indigo-900"
                    : isDone
                      ? "bg-emerald-50/70 border-emerald-200/70 text-emerald-800"
                      : "bg-slate-50/70 border-slate-100 text-slate-400"
                )}
              >
                <span
                  className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0",
                    isActive
                      ? "bg-indigo-600 text-white"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                  )}
                >
                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : item.id}
                </span>
                <span className="truncate">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step 1: Select Type */}
      {step === 1 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {isTypesLoading
            ? Array(4)
                .fill(0)
                .map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)
            : types?.map((type, idx) => {
                const hasAccess = canAccessPlan(type.requiredPlan);
                return (
                  <motion.div
                    key={type.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                  >
                    <Card
                      className={cn(
                        "h-full border-slate-200/90 shadow-xs transition-all overflow-hidden group",
                        hasAccess
                          ? "bg-white hover:border-indigo-300 hover:shadow-md cursor-pointer"
                          : "bg-slate-50/80 opacity-85"
                      )}
                      onClick={() => hasAccess && handleTypeSelect(type)}
                    >
                      <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className={cn(
                                "w-10 h-10 rounded-xl border flex items-center justify-center transition-colors",
                                hasAccess
                                  ? "bg-indigo-50 border-indigo-100 text-indigo-600 group-hover:bg-slate-950 group-hover:text-white group-hover:border-slate-950"
                                  : "bg-slate-100 border-slate-200 text-slate-400"
                              )}
                            >
                              <FileText className="w-5 h-5" />
                            </div>

                            {hasAccess ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] capitalize bg-slate-50 text-slate-600 border-slate-200"
                              >
                                {type.category || type.requiredPlan}
                              </Badge>
                            ) : (
                              <Link
                                to="/subscription"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-200 transition-colors"
                              >
                                <Lock className="w-3 h-3" />
                                Requires {type.requiredPlan}
                              </Link>
                            )}
                          </div>

                          <div>
                            <h3 className="text-base font-semibold text-slate-950">
                              {type.name}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                              {type.description}
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-400">
                            {type.questions?.length || 0} fields
                          </span>
                          {hasAccess ? (
                            <span className="font-medium text-indigo-600 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                              Select template
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <Link
                              to="/subscription"
                              onClick={(e) => e.stopPropagation()}
                              className="font-medium text-amber-700 hover:underline"
                            >
                              Upgrade plan
                            </Link>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
        </div>
      )}

      {/* Step 2 & 3: Form & Review */}
      {(step === 2 || step === 3) && (
        <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden relative">
          <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  {selectedType?.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {step === 2
                    ? "Complete the fields below to tailor your agreement."
                    : "Verify all details before generating the draft."}
                </p>
              </div>
            </div>
            {step === 3 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep(2)}
                className="h-8 text-xs gap-1.5 bg-white"
              >
                <Pencil className="w-3 h-3" />
                Edit Answers
              </Button>
            )}
          </div>

          <CardContent className="p-6 relative">
            <AnimatePresence>
              {createDocument.isPending && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm p-6 text-center"
                >
                  <AiOrb size="lg" active className="mb-5" />
                  <div className="h-8 overflow-hidden relative w-full max-w-xs">
                    <AnimatePresence mode="popLayout">
                      <motion.div
                        key={genStepIdx}
                        initial={{ y: 16, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -16, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="text-base font-semibold text-slate-950 absolute inset-x-0"
                      >
                        {GENERATION_STEPS[genStepIdx]}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Synthesizing tailored legal clauses...
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className={cn(
                  "space-y-6",
                  createDocument.isPending && "opacity-40 pointer-events-none"
                )}
              >
                {step === 2 ? (
                  <>
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-slate-900 font-semibold text-xs uppercase tracking-wider">
                            Document Title
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g., Mutual NDA - Acme Technologies"
                              className="bg-slate-50/60 border-slate-200 h-10"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-5 pt-5 border-t border-slate-100">
                      <h3 className="text-sm font-semibold text-slate-950">
                        Agreement Parameters
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {selectedType?.questions?.map((q: any) => (
                          <FormField
                            key={q.id}
                            control={form.control}
                            name={q.id}
                            render={({ field }) => (
                              <FormItem
                                className={cn(
                                  q.type === "textarea" ? "md:col-span-2" : ""
                                )}
                              >
                                <FormLabel className="text-slate-700 text-xs font-medium">
                                  {q.label}
                                  {q.required && (
                                    <span className="text-red-500 ml-1">*</span>
                                  )}
                                </FormLabel>

                                <FormControl>
                                  {q.type === "text" ? (
                                    <Input
                                      placeholder={q.placeholder}
                                      className="bg-white border-slate-200 h-10"
                                      {...field}
                                    />
                                  ) : q.type === "textarea" ? (
                                    <Textarea
                                      placeholder={q.placeholder}
                                      className="resize-none min-h-[100px] bg-white border-slate-200"
                                      {...field}
                                    />
                                  ) : q.type === "select" ? (
                                    <Select
                                      onValueChange={field.onChange}
                                      value={field.value || ""}
                                    >
                                      <SelectTrigger className="bg-white border-slate-200 h-10">
                                        <SelectValue
                                          placeholder={
                                            q.placeholder || "Select an option"
                                          }
                                        />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {q.options?.map((opt: string) => (
                                          <SelectItem key={opt} value={opt}>
                                            {opt}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  ) : q.type === "date" ? (
                                    <Popover>
                                      <PopoverTrigger asChild>
                                        <FormControl>
                                          <Button
                                            variant="outline"
                                            className={cn(
                                              "w-full pl-3 text-left font-normal bg-white border-slate-200 hover:bg-slate-50 h-10",
                                              !field.value && "text-slate-500"
                                            )}
                                          >
                                            {field.value ? (
                                              format(new Date(field.value), "PPP")
                                            ) : (
                                              <span>
                                                {q.placeholder || "Pick a date"}
                                              </span>
                                            )}
                                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                          </Button>
                                        </FormControl>
                                      </PopoverTrigger>
                                      <PopoverContent
                                        className="w-auto p-0"
                                        align="start"
                                      >
                                        <Calendar
                                          mode="single"
                                          selected={
                                            field.value
                                              ? new Date(field.value)
                                              : undefined
                                          }
                                          onSelect={(date) =>
                                            field.onChange(date?.toISOString())
                                          }
                                          disabled={(date) =>
                                            date < new Date("1900-01-01")
                                          }
                                          initialFocus
                                        />
                                      </PopoverContent>
                                    </Popover>
                                  ) : (
                                    <Input {...field} />
                                  )}
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  /* Step 3: Clean Review Summary */
                  <div className="space-y-5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Document Title
                      </span>
                      <p className="text-base font-semibold text-slate-950 mt-0.5">
                        {currentValues.title}
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {selectedType?.questions?.map((q: any) => {
                        const rawVal = currentValues[q.id];
                        const displayVal =
                          q.type === "date" && rawVal
                            ? format(new Date(rawVal), "PPP")
                            : rawVal || "—";
                        return (
                          <div
                            key={q.id}
                            className={cn(
                              "rounded-xl border border-slate-200/80 bg-white p-3.5",
                              q.type === "textarea" && "sm:col-span-2"
                            )}
                          >
                            <p className="text-[11px] font-medium text-slate-400">
                              {q.label}
                            </p>
                            <p className="text-sm text-slate-900 mt-1 whitespace-pre-wrap">
                              {displayVal}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-between pt-5 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep((step - 1) as any)}
                    className="bg-white"
                  >
                    Back
                  </Button>
                  <Button
                    type="submit"
                    className="gap-2 bg-slate-950 hover:bg-slate-800 text-white px-5"
                    disabled={createDocument.isPending}
                  >
                    {step === 2 ? (
                      <>
                        Continue to Review
                        <ChevronRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-indigo-300" />
                        {createDocument.isPending
                          ? "Generating..."
                          : "Generate Document"}
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
