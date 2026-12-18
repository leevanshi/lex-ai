import { useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getGetMeQueryOptions } from "@workspace/api-client-react";
import { format } from "date-fns";
import {
  User,
  Mail,
  Calendar as CalendarIcon,
  ShieldCheck,
  Building,
  Key,
  Loader2,
  CheckCircle2,
  Settings as SettingsIcon,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/lexai/PageHeader";
import { cn } from "@/lib/utils";

type SettingsTab = "profile" | "company" | "security";

export default function Settings() {
  const { user: clerkUser } = useUser();
  const { openUserProfile } = useClerk();
  const { data: dbUser } = useQuery(getGetMeQueryOptions());
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jurisdiction, setJurisdiction] = useState("India");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (clerkUser) {
      setFirstName(clerkUser.firstName || "");
      setLastName(clerkUser.lastName || "");
    }
    const savedCompany = localStorage.getItem("lexai_company_name");
    const savedJurisdiction = localStorage.getItem("lexai_default_jurisdiction");
    if (savedCompany) setCompanyName(savedCompany);
    if (savedJurisdiction) setJurisdiction(savedJurisdiction);
  }, [clerkUser]);

  const handleSaveProfile = async () => {
    if (!clerkUser) return;
    setSaving(true);
    try {
      await clerkUser.update({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      toast({
        title: "Profile updated",
        description: "Your account profile changes have been saved.",
      });
    } catch (err: any) {
      toast({
        title: "Update failed",
        description:
          err?.errors?.[0]?.message || "Could not update your Clerk profile.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCompany = () => {
    localStorage.setItem("lexai_company_name", companyName.trim());
    localStorage.setItem(
      "lexai_default_jurisdiction",
      jurisdiction.trim() || "India"
    );
    toast({
      title: "Organization defaults saved",
      description:
        "New document drafts will pre-fill these organization preferences.",
    });
  };

  const userInitial =
    clerkUser?.firstName?.charAt(0)?.toUpperCase() ||
    clerkUser?.primaryEmailAddress?.emailAddress?.charAt(0)?.toUpperCase() ||
    "U";

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "profile", label: "Profile", icon: User },
    { id: "company", label: "Organization", icon: Building },
    { id: "security", label: "Security", icon: Key },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <PageHeader
        eyebrow="Workspace Configuration"
        eyebrowIcon={<SettingsIcon className="w-3 h-3" />}
        title="Settings"
        serifTitle
        description="Manage your identity profile, organization drafting defaults, and session security."
      />

      <div className="grid md:grid-cols-12 gap-6 items-start">
        {/* Left Tab Rail */}
        <div className="md:col-span-4 lg:col-span-3 flex md:flex-col gap-1.5 bg-white p-2 rounded-xl border border-slate-200/90 shadow-xs overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap text-left",
                  active
                    ? "bg-indigo-50 text-indigo-700 border border-indigo-200/70"
                    : "text-slate-600 hover:text-slate-950 hover:bg-slate-50 border border-transparent"
                )}
              >
                <tab.icon
                  className={cn(
                    "w-4 h-4 shrink-0",
                    active ? "text-indigo-600" : "text-slate-400"
                  )}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Tab Content */}
        <div className="md:col-span-8 lg:col-span-9 space-y-6">
          {activeTab === "profile" && (
            <>
              <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
                <CardHeader className="bg-slate-50/70 border-b border-slate-100">
                  <CardTitle className="text-base font-semibold text-slate-950">
                    Profile Information
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Personal identity and contact details synced with Clerk.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    {clerkUser?.imageUrl ? (
                      <img
                        src={clerkUser.imageUrl}
                        alt={clerkUser.fullName || "User"}
                        className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shadow-xs"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-slate-950 text-white flex items-center justify-center text-xl font-semibold shadow-xs">
                        {userInitial}
                      </div>
                    )}
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-slate-950">
                        {clerkUser?.fullName || "LexAI Member"}
                      </h3>
                      <p className="text-xs text-slate-500 capitalize">
                        {dbUser?.plan || "free"} Plan Member
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-1.5 h-8 text-xs bg-white"
                        onClick={() => openUserProfile()}
                      >
                        Manage Avatar &amp; Account
                      </Button>
                    </div>
                  </div>

                  <Separator className="bg-slate-100" />

                  <div className="space-y-4 max-w-lg">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="grid gap-1.5">
                        <Label htmlFor="firstName" className="text-xs">
                          First Name
                        </Label>
                        <Input
                          id="firstName"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className="bg-white border-slate-200 h-9"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="lastName" className="text-xs">
                          Last Name
                        </Label>
                        <Input
                          id="lastName"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className="bg-white border-slate-200 h-9"
                        />
                      </div>
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="email" className="text-xs">
                        Email Address
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <Input
                          id="email"
                          value={
                            clerkUser?.primaryEmailAddress?.emailAddress || ""
                          }
                          disabled
                          className="pl-9 bg-slate-50 text-slate-500 border-slate-200 h-9"
                        />
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Email addresses are managed through your Clerk authentication profile.
                      </p>
                    </div>
                  </div>

                  <Button
                    onClick={handleSaveProfile}
                    disabled={saving}
                    className="bg-slate-950 hover:bg-slate-800 text-white"
                  >
                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Save Changes
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
                <CardHeader className="bg-slate-50/70 border-b border-slate-100">
                  <CardTitle className="text-base font-semibold text-slate-950">
                    Account Metadata
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <dl className="divide-y divide-slate-100">
                    <div className="py-3 flex justify-between items-center gap-4">
                      <dt className="text-xs sm:text-sm font-medium text-slate-500 flex items-center gap-2">
                        <User className="w-4 h-4 text-slate-400" /> Account ID
                      </dt>
                      <dd className="text-xs text-slate-900 font-mono bg-slate-100 px-2.5 py-1 rounded-md">
                        {dbUser?.id || "---"}
                      </dd>
                    </div>
                    <div className="py-3 flex justify-between items-center gap-4">
                      <dt className="text-xs sm:text-sm font-medium text-slate-500 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-slate-400" /> Role
                      </dt>
                      <dd className="text-xs sm:text-sm font-medium text-slate-900">
                        Workspace Owner
                      </dd>
                    </div>
                    <div className="py-3 flex justify-between items-center gap-4">
                      <dt className="text-xs sm:text-sm font-medium text-slate-500 flex items-center gap-2">
                        <CalendarIcon className="w-4 h-4 text-slate-400" />{" "}
                        Member Since
                      </dt>
                      <dd className="text-xs sm:text-sm text-slate-900">
                        {dbUser?.createdAt
                          ? format(new Date(dbUser.createdAt), "MMMM d, yyyy")
                          : "---"}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </>
          )}

          {activeTab === "company" && (
            <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
              <CardHeader className="bg-slate-50/70 border-b border-slate-100">
                <CardTitle className="text-base font-semibold text-slate-950">
                  Organization &amp; Drafting Defaults
                </CardTitle>
                <CardDescription className="text-xs">
                  Pre-fill company and jurisdiction fields when creating new legal drafts.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5 max-w-lg">
                <div className="grid gap-1.5">
                  <Label htmlFor="companyName" className="text-xs">
                    Organization / Firm Name
                  </Label>
                  <Input
                    id="companyName"
                    placeholder="e.g. Acme Technologies Pvt. Ltd."
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="bg-white border-slate-200 h-9"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="jurisdiction" className="text-xs">
                    Default Jurisdiction
                  </Label>
                  <Input
                    id="jurisdiction"
                    placeholder="India"
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value)}
                    className="bg-white border-slate-200 h-9"
                  />
                </div>
                <Button
                  onClick={handleSaveCompany}
                  className="bg-slate-950 hover:bg-slate-800 text-white"
                >
                  Save Preferences
                </Button>
              </CardContent>
            </Card>
          )}

          {activeTab === "security" && (
            <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
              <CardHeader className="bg-slate-50/70 border-b border-slate-100">
                <CardTitle className="text-base font-semibold text-slate-950">
                  Security &amp; Session Controls
                </CardTitle>
                <CardDescription className="text-xs">
                  Authentication, MFA, and data isolation guarantees.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">
                      Clerk JWT Session Active
                    </p>
                    <p className="text-xs text-emerald-900/85 leading-relaxed">
                      All contracts, drafts, and legal queries are scoped to your verified Clerk identity with per-user AI quota protection.
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  className="bg-white"
                  onClick={() => openUserProfile()}
                >
                  Manage Password, MFA &amp; Active Sessions
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
