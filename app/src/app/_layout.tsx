import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient, focusManager, useIsRestoring } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { ActivityIndicator, AppState } from "react-native";

import { shouldRetry } from "@/api/errors";
import { KEEP_FOR_MS, KEPT_ROOTS, chunkedStorage, serializeSaved, shouldKeep } from "@/api/offline";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { clearTaskReminders } from "@/features/capture/reminders";
import { clearKapitel } from "@/features/articles/store";
import { clearTicks } from "@/features/dashboard/ticks";
import { clearTodayWords } from "@/features/dashboard/useTodayWords";
import { clearReminder } from "@/features/reminders/reminder";
import { clearOutbox } from "@/features/review/outbox";
import { clearPickers } from "@/features/practice/pickerStore";
import { clearChanges, waitingChanges } from "@/features/sync/outbox";
import { syncNow } from "@/features/sync/run";
import { envProblems } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { Centered } from "@/ui/components";
import { ConfigProblemScreen } from "@/ui/ErrorScreen";
import { APP_FONTS } from "@/ui/fonts";
import { AppThemeProvider } from "@/ui/ThemeProvider";

// Keep the splash screen up until the app font has loaded, so text never jumps from one font to
// another on the first screen.
void SplashScreen.preventAutoHideAsync().catch(() => {});

// If any screen crashes, show a way out instead of a blank page.
export { AppErrorBoundary as ErrorBoundary } from "@/ui/ErrorScreen";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, staleTime: 30_000 },
  },
});

// Saved answers must stay in memory too, or they would be dropped from the phone's copy when
// their screen is closed. Infinity: how long the copy lasts is decided by `maxAge` below.
for (const root of KEPT_ROOTS) queryClient.setQueryDefaults([root], { gcTime: Infinity });

// Coming back to the app refreshes what is on screen. React Query can't see this by itself here.
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

// What the screens show is kept on the phone and drawn at once on the next start, then refreshed
// when the server answers (see api/offline.ts).
const persister = createAsyncStoragePersister({
  storage: chunkedStorage(AsyncStorage),
  key: "query-cache:v1",
  serialize: serializeSaved,
});
const persistOptions = {
  persister,
  maxAge: KEEP_FOR_MS,
  // Change this whenever any saved response changes shape (v7: the Today plan's speaking item
  // gained a word pool; v6: sentence lessons gained levels and sections). Data saved under another
  // buster is thrown away on start, so an old copy can never be drawn by a screen that expects new
  // fields, which would crash before it fetches again.
  buster: "v7",
  dehydrateOptions: { shouldDehydrateQuery: shouldKeep, shouldDehydrateMutation: () => false },
};

/** Everything restored from the phone is out of date until the server says otherwise. */
function refreshRestored() {
  void (async () => {
    // Changes made offline go up first, or a fresh copy from the server would not have them yet.
    if ((await waitingChanges()).length > 0) await syncNow(queryClient).catch(() => undefined);
    await queryClient.invalidateQueries();
  })();
}

/** Study data stays private: signing out removes everything kept on the phone. */
function useClearDataOnSignOut() {
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        queryClient.clear();
        void persister.removeClient();
        void clearOutbox();
        void clearChanges();
        void clearTicks();
        void clearTodayWords();
        void clearPickers();
        void clearKapitel();
        void clearReminder();
        void clearTaskReminders();
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
}

function RootNavigator() {
  const { session, loading } = useAuth();
  const restoring = useIsRestoring();
  useClearDataOnSignOut();

  // Signed out with saved answers still on the phone (the sign-out happened before the listener
  // above was ready): the next person to sign in must not see them.
  const signedOut = !loading && session === null;
  useEffect(() => {
    if (restoring || !signedOut) return;
    queryClient.clear();
    void persister.removeClient();
  }, [restoring, signedOut]);

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }

  const signedIn = session !== null;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  // If the font can't load, carry on in the phone's own font rather than never opening.
  const fontsReady = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (fontsReady) SplashScreen.hide();
  }, [fontsReady]);
  if (!fontsReady) return null;

  // A build made without its settings can't sign in or reach the server. Say so, and say which.
  if (envProblems.length > 0) {
    return (
      <AppThemeProvider>
        <ConfigProblemScreen problems={envProblems} />
      </AppThemeProvider>
    );
  }
  return (
    // The share-intent provider goes outermost, as its docs ask: a message shared from another app
    // must be caught even before sign-in finishes, and is handled once the learner is in.
    <ShareIntentProvider>
      <AppThemeProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions}
          onSuccess={refreshRestored}
        >
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </PersistQueryClientProvider>
      </AppThemeProvider>
    </ShareIntentProvider>
  );
}
