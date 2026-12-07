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
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";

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
        description: err?.errors?.[0]?.message || "Could not update your Clerk profile.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCompany = () => {
    localStorage.setItem("lexai_company_name", companyName.trim());
    localStorage.setItem("lexai_default_jurisdiction", jurisdiction.trim() || "India");
    toast({
      title: "Organization defaults saved",
      description: "Saved workspace organization preferences locally.",
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="text-slate-500 mt-1">Manage your account preferences and personal information.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="flex flex-col gap-1">
          <Button
            variant={activeTab === "profile" ? "secondary" : "ghost"}
            className={`justify-start font-medium ${
              activeTab === "profile" ? "text-slate-900 bg-slate-100" : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab("profile")}
          >
            <User className="w-4 h-4 mr-2" /> Profile
          </Button>
          <Button
            variant={activeTab === "company" ? "secondary" : "ghost"}
            className={`justify-start font-medium ${
              activeTab === "company" ? "text-slate-900 bg-slate-100" : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab("company")}
          >
            <Building className="w-4 h-4 mr-2" /> Company Details
          </Button>
          <Button
            variant={activeTab === "security" ? "secondary" : "ghost"}
            className={`justify-start font-medium ${
              activeTab === "security" ? "text-slate-900 bg-slate-100" : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab("security")}
          >
            <Key className="w-4 h-4 mr-2" /> Security
          </Button>
        </div>

        <div className="md:col-span-2 space-y-6">
          {activeTab === "profile" && (
            <>
              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-slate-50 border-b border-slate-100">
                  <CardTitle>Profile Information</CardTitle>
                  <CardDescription>Personal details and contact information.</CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 rounded-full bg-slate-900 text-white flex items-center justify-center text-2xl font-bold border-4 border-white shadow-sm ring-1 ring-slate-100">
                      {clerkUser?.firstName?.charAt(0) ||
                        clerkUser?.primaryEmailAddress?.emailAddress?.charAt(0)?.toUpperCase() ||
                        "U"}
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-slate-900">
                        {clerkUser?.fullName || "User"}
                      </h3>
                      <p className="text-sm text-slate-500 capitalize">
                        {dbUser?.plan || "free"} Plan Member
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2 h-8"
                        onClick={() => openUserProfile()}
                      >
                        Manage Avatar & Account
                      </Button>
                    </div>
                  </div>

                  <Separator className="bg-slate-100" />

                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4 max-w-md">
                      <div className="grid gap-2">
                        <Label htmlFor="firstName">First Name</Label>
                        <Input
                          id="firstName"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className="bg-white border-slate-200"
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="lastName">Last Name</Label>
                        <Input
                          id="lastName"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className="bg-white border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="email">Email Address</Label>
                      <div className="flex gap-2 max-w-md">
                        <div className="relative flex-1">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <Input
                            id="email"
                            value={clerkUser?.primaryEmailAddress?.emailAddress || ""}
                            disabled
                            className="pl-9 bg-slate-50 text-slate-500 border-slate-200"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-slate-500">
                        Email addresses are managed through your Clerk authentication profile.
                      </p>
                    </div>
                  </div>

                  <Button onClick={handleSaveProfile} disabled={saving} className="mt-4">
                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Save Changes
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-slate-50 border-b border-slate-100">
                  <CardTitle>Account Details</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <dl className="divide-y divide-slate-100">
                    <div className="py-3 flex justify-between">
                      <dt className="text-sm font-medium text-slate-500 flex items-center gap-2">
                        <User className="w-4 h-4" /> Account ID
                      </dt>
                      <dd className="text-sm text-slate-900 font-mono bg-slate-50 px-2 py-0.5 rounded">
                        {dbUser?.id || "---"}
                      </dd>
                    </div>
                    <div className="py-3 flex justify-between">
                      <dt className="text-sm font-medium text-slate-500 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" /> Role
                      </dt>
                      <dd className="text-sm text-slate-900">Owner</dd>
                    </div>
                    <div className="py-3 flex justify-between">
                      <dt className="text-sm font-medium text-slate-500 flex items-center gap-2">
                        <CalendarIcon className="w-4 h-4" /> Member Since
                      </dt>
                      <dd className="text-sm text-slate-900">
                        {dbUser?.createdAt ? format(new Date(dbUser.createdAt), "MMMM d, yyyy") : "---"}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </>
          )}

          {activeTab === "company" && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="bg-slate-50 border-b border-slate-100">
                <CardTitle>Company & Drafting Defaults</CardTitle>
                <CardDescription>Default organization context for legal drafting.</CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid gap-2 max-w-md">
                  <Label htmlFor="companyName">Organization / Firm Name</Label>
                  <Input
                    id="companyName"
                    placeholder="e.g. Acme Technologies Pvt. Ltd."
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="bg-white border-slate-200"
                  />
                </div>
                <div className="grid gap-2 max-w-md">
                  <Label htmlFor="jurisdiction">Default Jurisdiction</Label>
                  <Input
                    id="jurisdiction"
                    placeholder="India"
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value)}
                    className="bg-white border-slate-200"
                  />
                </div>
                <Button onClick={handleSaveCompany}>Save Preferences</Button>
              </CardContent>
            </Card>
          )}

          {activeTab === "security" && (
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="bg-slate-50 border-b border-slate-100">
                <CardTitle>Security & Session Controls</CardTitle>
                <CardDescription>Authentication, MFA, and data isolation controls.</CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Clerk JWT Session Active</p>
                    <p className="text-xs mt-1 text-emerald-800">
                      All contracts, drafts, and legal queries are scoped to your verified Clerk identity with per-user AI quota protection.
                    </p>
                  </div>
                </div>
                <Button variant="outline" onClick={() => openUserProfile()}>
                  Manage Password, MFA & Active Sessions
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
