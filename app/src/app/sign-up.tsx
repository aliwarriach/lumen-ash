import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

import { AuthShell } from "@/features/auth/AuthShell";
import { looksLikeEmail, passwordProblem } from "@/features/auth/password";
import { supabase } from "@/lib/supabase";
import { Text } from "@/ui/Text";
import { Button, ErrorText, Field, TextLink } from "@/ui/components";
import { makeStyles } from "@/ui/theme";

// Open sign-up: anyone can make an account, but must confirm their email first. Two steps, no
// links to open: we email a code and the person types it here, which also signs them in. (The
// "Confirm sign up" email in Supabase must contain {{ .Token }}: see README.)
// The username is chosen on the first sign-in (see features/account/UsernameGate.tsx).
export default function SignUp() {
  const styles = useStyles();
  // Set when sign-in found an account whose email was never confirmed: start on the code screen.
  const { confirm: unconfirmedEmail } = useLocalSearchParams<{ confirm?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(unconfirmedEmail ?? null);
  const [code, setCode] = useState("");

  const problem = passwordProblem(password, again);
  const ready = looksLikeEmail(email) && problem === null;

  async function signUp() {
    setBusy(true);
    setError(null);
    try {
      const { error: authError } = await supabase.auth.signUp({ email: email.trim(), password });
      if (authError) setError(authError.message);
      else setSentTo(email.trim());
    } catch {
      setError("Can't reach the sign-up service. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // The earlier code may have expired, so send a fresh one. A failure here (for example the
    // once-a-minute limit) is ignored: "Send a new code" is on the screen.
    if (unconfirmedEmail) void supabase.auth.resend({ type: "signup", email: unconfirmedEmail }).catch(() => {});
  }, [unconfirmedEmail]);

  async function confirm() {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      const { error: codeError } = await supabase.auth.verifyOtp({
        email: sentTo,
        token: code.trim(),
        type: "signup",
      });
      // On success the code signs the person in, and the app then leaves this screen on its own.
      if (codeError) {
        setError("That code didn't work. Check it, or ask for a new one (codes expire after an hour).");
      }
    } catch {
      setError("Can't reach the service. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendAgain() {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: sentTo });
      if (resendError) setError(resendError.message);
    } catch {
      setError("Can't reach the service. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    const codeReady = code.trim().length >= 6;
    return (
      <AuthShell title="Enter the code">
        <Text style={styles.body}>We sent a code to {sentTo}.</Text>
        <Field
          label="Code from the email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="one-time-code"
          keyboardType="number-pad"
          returnKeyType="go"
          onSubmitEditing={() => codeReady && !busy && void confirm()}
          value={code}
          onChangeText={setCode}
        />
        <Text style={styles.spam}>No email? Check your Spam or Junk folder. The code can take a minute.</Text>
        {error && <ErrorText error={error} />}
        <Button label="Confirm email" busy={busy} disabled={!codeReady} onPress={() => void confirm()} />
        <TextLink label="Send a new code" onPress={() => void sendAgain()} />
        <TextLink label="Back to sign in" onPress={() => router.replace("/sign-in")} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your account" subtitle="Free. You confirm your email first.">
      <Field
        label="Email"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        returnKeyType="next"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="Password (at least 8 characters)"
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
        returnKeyType="next"
        value={password}
        onChangeText={setPassword}
      />
      <Field
        label="Password again"
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
        returnKeyType="go"
        onSubmitEditing={() => ready && !busy && void signUp()}
        value={again}
        onChangeText={setAgain}
      />
      {again.length > 0 && problem ? <ErrorText error={problem} /> : null}
      {error && <ErrorText error={error} />}
      <Button label="Create account" busy={busy} disabled={!ready} onPress={() => void signUp()} />
      <TextLink label="I already have an account" onPress={() => router.replace("/sign-in")} />
    </AuthShell>
  );
}

const useStyles = makeStyles((colors) => ({
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  spam: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: colors.text },
}));
