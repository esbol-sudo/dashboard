import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LOGIN_URL } from "@/lib/auth";

export function LoginPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">LifeOS</CardTitle>
          <CardDescription>Личное пространство. Вход только для владельца.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <a href={LOGIN_URL}>Войти через Google</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
