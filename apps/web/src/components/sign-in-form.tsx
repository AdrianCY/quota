import { Button } from "@quota/ui/components/button";
import { useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";

import Loader from "./loader";

export default function SignInForm() {
  const { isPending } = authClient.useSession();
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);

    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/login",
      });
    } catch (error) {
      setIsSigningIn(false);
      toast.error(error instanceof Error ? error.message : "Unable to continue with Google");
    }
  };

  if (isPending) {
    return <Loader />;
  }

  return (
    <div className="mx-auto w-full mt-10 max-w-md p-6">
      <h1 className="mb-3 text-center text-3xl font-bold">Continue with Google</h1>
      <p className="mb-6 text-center text-sm text-muted-foreground">
        Sign in to Quota with your Google account.
      </p>
      <Button className="w-full" onClick={handleGoogleSignIn} disabled={isSigningIn}>
        {isSigningIn ? "Redirecting..." : "Continue with Google"}
      </Button>
    </div>
  );
}
