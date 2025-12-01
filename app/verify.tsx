import { ThemedText } from "@/components/themed-text";
import { useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Button, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

const WEBVIEW_URL = process.env.EXPO_PUBLIC_LIVENESS_WEB_URL ?? "";

const LIVENESS_API_BASE = process.env.EXPO_PUBLIC_LIVENESS_API_BASE;

type CreateSessionResponse =
  | {
      success: true;
      message: string;
      data: {
        sessionId: string;
        message: string;
        success: boolean;
        region: string;
        pid: string;
      };
    }
  | {
      success: false;
      message: string;
      data: null;
    };

/** Response data returned from the liveness result API; consumed by the result screen. */
type SessionResultData = {
  Confidence: number;
  [key: string]: unknown;
};

type SessionResultResponse =
  | {
      success: true;
      message: string;
      data: SessionResultData | null;
    }
  | {
      success: false;
      message: string;
      data: null;
    };

const MESSAGE_EVENTS = {
  NO_SESSION_ID_ERROR: "NO_SESSION_ID_ERROR",
  LIVENESS_ERROR: "LIVENESS_ERROR",
  LIVENESS_ANALYSIS_COMPLETE: "LIVENESS_ANALYSIS_COMPLETE",
  LIVENESS_CONFIRMED: "LIVENESS_CONFIRMED",
} as const;

export default function WebViewScreen() {
  const router = useRouter();
  const webviewRef = useRef<WebView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const postToWebView = useCallback((payload: unknown) => {
    if (!webviewRef.current) return;
    webviewRef.current.postMessage(JSON.stringify(payload));
  }, []);

  const createSession = useCallback(async () => {
    try {
      setLoading(true);
      setFatalError(null);
      const response = await fetch(`${LIVENESS_API_BASE}/create-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const payload = (await response.json()) as CreateSessionResponse;
      if (!response.ok || !payload.success || !payload.data?.sessionId) {
        throw new Error(payload?.message || "Failed to create session");
      }
      setSessionId(payload.data.sessionId);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create session";
      Alert.alert("Liveness", message);
      setFatalError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchResult = useCallback(
    async (id: string): Promise<SessionResultResponse> => {
      const response = await fetch(`${LIVENESS_API_BASE}/session-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: id }),
      });
      const payload = (await response.json()) as SessionResultResponse;
      if (!response.ok || !payload.success) {
        throw new Error(payload?.message || "Failed to fetch result");
      }
      return payload;
    },
    []
  );

  const handleHostValidation = useCallback(
    async (id: string) => {
      try {
        const result = await fetchResult(id);
        postToWebView({
          event: MESSAGE_EVENTS.LIVENESS_CONFIRMED,
          data: result,
        });
        const response = JSON.stringify(result);
        router.push({ pathname: "/result", params: { data: response } });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Liveness validation failed";
        postToWebView({
          event: MESSAGE_EVENTS.LIVENESS_ERROR,
          data: { message },
        });
        Alert.alert("Liveness", message);
      }
    },
    [fetchResult, postToWebView, router]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const data = JSON.parse(event.nativeEvent.data);
      switch (data.event) {
        case MESSAGE_EVENTS.LIVENESS_ANALYSIS_COMPLETE: {
          const id = data.data?.sessionId ?? sessionId;
          if (!id) {
            Alert.alert("Liveness", "Session ID missing for validation.");
            return;
          }
          handleHostValidation(id);
          break;
        }
        case MESSAGE_EVENTS.NO_SESSION_ID_ERROR:
          Alert.alert("Liveness", "Webview missing session. Restarting...");
          createSession();
          break;
        case MESSAGE_EVENTS.LIVENESS_ERROR:
          console.error(data);
          Alert.alert("Liveness", data?.data?.message || "Liveness error");
          break;
        default:
          break;
      }
    },
    [createSession, handleHostValidation, sessionId]
  );

  useEffect(() => {
    createSession();
  }, [createSession]);

  const webViewUrl = useMemo(() => {
    if (!sessionId) return WEBVIEW_URL;
    const separator = WEBVIEW_URL.includes("?") ? "&" : "?";
    return `${WEBVIEW_URL}${separator}sessionId=${encodeURIComponent(
      sessionId
    )}`;
  }, [sessionId]);

  console.log(permission?.granted);

  if (!permission) {
    return <View />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <ThemedText>We need your permission to show the camera</ThemedText>
        <Button onPress={requestPermission} title="Grant permission" />
      </SafeAreaView>
    );
  }

  if (fatalError && !sessionId) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <ThemedText style={{ marginBottom: 12 }}>
          {fatalError || "Unable to start liveness."}
        </ThemedText>
        <Button title="Try again" onPress={createSession} />
      </SafeAreaView>
    );
  }

  console.log({ sessionId });

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {(loading || !sessionId) && (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator />
        </View>
      )}
      {!loading && sessionId && (
        <WebView
          ref={webviewRef}
          startInLoadingState
          originWhitelist={["*"]}
          allowsFullscreenVideo
          javaScriptCanOpenWindowsAutomatically
          javaScriptEnabled
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          onMessage={handleMessage}
          style={{ flex: 1 }}
          source={{ uri: webViewUrl }}
        />
      )}
    </SafeAreaView>
  );
}
