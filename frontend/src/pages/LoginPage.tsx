import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LOGIN_URL } from "@/lib/auth";
import { tr } from "@/lib/i18n";

export function LoginPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">LifeOS</CardTitle>
          <CardDescription>
            {tr("Personal workspace. Sign-in is limited to its owner.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <a href={LOGIN_URL}>{tr("Sign in with Google")}</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
