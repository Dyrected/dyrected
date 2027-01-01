import React, { useState } from "react";
import { useDyrected } from "../../providers/dyrected-context";
import { Button } from "../../components/ui/button";
import { PasswordInput } from "../../components/ui/password-input";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { AuthBrandMark, AuthPoweredBy, useAuthBranding } from "../../components/auth/auth-branding";

export function FirstUserPage({
  collectionSlug,
  setupTokenRequired = false,
  requiredFields = [],
  onComplete
}: {
  collectionSlug: string;
  /** The server has `DYRECTED_SETUP_TOKEN` set, so the first account needs it. */
  setupTokenRequired?: boolean;
  /** Fields the admins collection insists on, such as `name`. */
  requiredFields?: Array<{ name: string; label?: string }>;
  onComplete: (data: any) => void
}) {
  const { client } = useDyrected();
  const { text } = useAuthBranding();
  const [setupToken, setSetupToken] = useState("");
  const [profile, setProfile] = useState<Record<string, string>>({});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const data = await client!.collection(collectionSlug).registerFirstUser({
        ...profile,
        email,
        password,
        ...(setupTokenRequired ? { setupToken: setupToken.trim() } : {}),
      });
      toast.success("Admin account created successfully");
      onComplete(data);
    } catch (err: any) {
      const message = err.message || "Failed to create initial user";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dy-flex dy-min-h-screen dy-items-center dy-justify-center dy-bg-background dy-px-4">
      <div className="dy-w-full dy-max-w-sm dy-space-y-8">
        <AuthBrandMark />
        <div className="dy-space-y-2 dy-text-center">
          <h1 className="dy-text-2xl dy-font-semibold dy-tracking-tight">
            {text("auth.firstUser.title", "Setup Admin Account")}
          </h1>
          <p className="dy-text-sm dy-text-muted-foreground">
            {text("auth.firstUser.subtitle", "Create the first administrative user to get started")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="dy-space-y-4">
          {setupTokenRequired && (
            <div className="dy-space-y-2">
              <Label htmlFor="setup-token">Setup token</Label>
              <PasswordInput
                id="setup-token"
                autoComplete="off"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                required
                className="dy-bg-transparent"
              />
              <p className="dy-text-xs dy-text-muted-foreground">
                This is the value of <code>DYRECTED_SETUP_TOKEN</code> on your server.
              </p>
            </div>
          )}
          {requiredFields.map((field) => (
            <div key={field.name} className="dy-space-y-2">
              <Label htmlFor={`first-user-${field.name}`}>
                {field.label || field.name.charAt(0).toUpperCase() + field.name.slice(1)}
              </Label>
              <Input
                id={`first-user-${field.name}`}
                autoComplete={field.name === "name" ? "name" : undefined}
                value={profile[field.name] ?? ""}
                onChange={(e) => setProfile((prev) => ({ ...prev, [field.name]: e.target.value }))}
                required
                className="dy-bg-transparent"
              />
            </div>
          ))}
          <div className="dy-space-y-2">
            <Label htmlFor="email">Admin Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="dy-bg-transparent"
            />
          </div>
          <div className="dy-space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="dy-bg-transparent"
            />
          </div>
          <div className="dy-space-y-2">
            <Label htmlFor="confirm-password">Confirm Password</Label>
            <PasswordInput
              id="confirm-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="dy-bg-transparent"
            />
          </div>

          {error && (
            <div className="dy-text-xs dy-text-destructive dy-font-medium dy-bg-destructive/10 dy-p-3 dy-rounded-md">
              {error}
            </div>
          )}

          <Button type="submit" className="dy-w-full" disabled={loading}>
            {loading ? "Creating account..." : "Create Admin Account"}
          </Button>
        </form>

        <div className="dy-pt-4 dy-border-t dy-text-center dy-space-y-2">
          <AuthPoweredBy
            href="https://dyrected.com?utm_source=admin&utm_medium=auth&utm_campaign=first-user"
            suffix="Initial Setup"
          />
        </div>
      </div>
    </div>
  );
}
