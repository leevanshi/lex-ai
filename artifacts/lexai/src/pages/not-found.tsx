import { Link } from "wouter";
import { ArrowLeft, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BrandLogo } from "@/components/lexai/BrandLogo";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background lex-ambient-glow px-4 py-12">
      <div className="mb-8">
        <Link to="/">
          <BrandLogo size="md" />
        </Link>
      </div>

      <Card className="w-full max-w-md border-slate-200/90 bg-white shadow-sm">
        <CardContent className="p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center mx-auto">
            <SearchX className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-600 font-semibold">
              404 • Not Found
            </span>
            <h1 className="font-serif text-2xl font-medium text-slate-950">
              This page could not be found
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              The route you requested does not exist or may have been moved.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-center gap-3">
            <Link to="/dashboard">
              <Button className="bg-slate-950 hover:bg-slate-800 text-white gap-2">
                <ArrowLeft className="w-4 h-4" />
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
