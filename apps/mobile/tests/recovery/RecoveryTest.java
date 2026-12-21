import java.util.ArrayList;
import java.util.List;

public class RecoveryTest {
    public static void main(String[] args) {
        MainActivity first = launch(null);
        first.onResume();
        WebView other = new WebView();
        first.loss(other);
        check(other.getParent() != null && first.bridge != null && first.restarts == 0,
            "a different view cannot retire this bridge");
        Bridge old = first.bridge;
        endRenderer(first);
        check(old.stops == 1 && first.restarts == 1, "retire foreground bridge and restart once");
        first.loss(old.view);
        first.onPause();
        first.onResume();
        check(old.destroyed == 1 && first.restarts == 1, "late callbacks do not restart twice");

        Bundle saved = new Bundle();
        first.onSaveInstanceState(saved);
        first.onDestroy();
        first.loss(old.view);
        check(old.destroyed == 1, "activity cleanup cannot destroy the retired bridge again");
        MainActivity second = launch(saved);
        second.onResume();
        endRenderer(second);
        AlertDialog prompt = second.visible;
        check(prompt != null && second.restarts == 0, "repeated failure needs an explicit retry");
        second.onPause();
        check(second.visible == null, "dismiss prompt on leaving foreground");
        second.onResume();
        prompt.accept();
        prompt.decline();
        check(!second.finishing && second.restarts == 0, "stale prompt cannot close or restart");
        second.visible.accept();
        second.visible.accept();
        check(second.restarts == 1, "one restart for an explicit retry");
        Bundle retried = new Bundle();
        second.onPause();
        second.onSaveInstanceState(retried);
        second.onDestroy();
        MainActivity third = launch(retried);
        third.onResume();
        endRenderer(third);
        check(third.visible != null && third.restarts == 0, "manual recovery never re-arms a crash loop");
        lifecycle(saved);
        System.out.println("Renderer recovery passed");
    }

    private static void lifecycle(Bundle saved) {
        MainActivity background = launch(null);
        background.onResume();
        background.onPause();
        background.activityDepth = 0;
        Bridge stopped = background.bridge;
        endRenderer(background);
        check(stopped.stops == 0 && background.restarts == 0, "no extra stop or background recreation");
        background.onResume();
        check(background.restarts == 1, "resume replaces the renderer");

        MainActivity loading = launch(saved);
        endRenderer(loading);
        check(loading.visible == null && loading.restarts == 0, "no prompt before resume");
        loading.onResume();
        loading.visible.decline();
        check(loading.finishing && loading.restarts == 0, "close without launching again");
        MainActivity closing = launch(null);
        closing.onResume();
        closing.finish();
        endRenderer(closing);
        check(closing.restarts == 0 && closing.visible == null, "finish only tears down");
        MainActivity rotated = launch(null);
        rotated.onResume();
        rotated.changing = true;
        endRenderer(rotated);
        check(rotated.restarts == 0, "configuration change already replaces the activity");
        MainActivity cancelled = launch(null);
        endRenderer(cancelled);
        cancelled.finish();
        cancelled.onResume();
        check(cancelled.restarts == 0 && cancelled.visible == null, "finish cancels queued recovery");
    }

    private static MainActivity launch(Bundle saved) {
        MainActivity activity = new MainActivity();
        activity.onCreate(saved);
        check(activity.bridge.listener != null, "register renderer listener before creating the bridge");
        check(activity.bridge.plugins.equals(List.of(
                FuryProfilePlugin.class, FuryFocusPlugin.class, FuryThermalPlugin.class, FuryHapticsPlugin.class)),
            "retain local plugin registration");
        return activity;
    }

    private static void endRenderer(MainActivity activity) {
        Bridge bridge = activity.bridge;
        check(activity.loss(bridge.view), "handle the loss");
        check(activity.bridge == null && bridge.destroyed == 1, "drop all live ownership");
    }

    static void check(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }
}

class BridgeActivity {
    final Bridge.Builder bridgeBuilder = new Bridge.Builder();
    int activityDepth = 1;
    Bridge bridge;
    AlertDialog visible;
    boolean finishing, changing, destroyed;
    int restarts;
    protected void onCreate(Bundle state) { bridge = new Bridge(bridgeBuilder); }
    public void registerPlugin(Class<?> type) { bridgeBuilder.plugins.add(type); }
    public void onResume() {}
    public void onPause() {}
    public void onDestroy() { destroyed = true; if (bridge != null) bridge.onDestroy(); }
    public void onSaveInstanceState(Bundle state) {}
    public boolean isFinishing() { return finishing; }
    public boolean isDestroyed() { return destroyed; }
    public boolean isChangingConfigurations() { return changing; }
    public void finish() { finishing = true; }
    boolean loss(WebView view) {
        return bridgeBuilder.listener.onRenderProcessGone(view, new RenderProcessGoneDetail());
    }
}

class Bridge {
    static class Builder {
        final List<Class<?>> plugins = new ArrayList<>();
        WebViewListener listener;
        public Builder addWebViewListener(WebViewListener value) { listener = value; return this; }
    }
    final WebView view = new WebView();
    final List<Class<?>> plugins;
    final WebViewListener listener;
    int stops, destroyed;
    Bridge(Builder input) { plugins = List.copyOf(input.plugins); listener = input.listener; }
    public WebView getWebView() { return view; }
    public void onStop() { stops++; }
    public void onDestroy() {
        RecoveryTest.check(view.getParent() == null, "detach before destroy");
        destroyed++;
    }
}

class WebView {
    ViewGroup parent = new ViewGroup();
    Object getParent() { return parent; }
}
class ViewGroup {
    void removeView(WebView child) { child.parent = null; }
}
class Bundle {
    private final java.util.Map<String, Boolean> flags = new java.util.HashMap<>();
    boolean getBoolean(String key) { return flags.getOrDefault(key, false); }
    void putBoolean(String key, boolean flag) { flags.put(key, flag); }
}
class AlertDialog {
    interface Click { void call(AlertDialog dialog, int action); }
    BridgeActivity owner;
    Click positive, negative;
    void accept() { positive.call(this, 1); }
    void decline() { negative.call(this, 0); }
    void dismiss() { owner.visible = null; }
    static class Builder {
        final AlertDialog alert = new AlertDialog();
        Builder(BridgeActivity owner) { alert.owner = owner; }
        Builder setTitle(int title) { return this; }
        Builder setMessage(int text) { return this; }
        Builder setCancelable(boolean value) { return this; }
        Builder setPositiveButton(int title, Click listener) { alert.positive = listener; return this; }
        Builder setNegativeButton(int title, Click listener) { alert.negative = listener; return this; }
        AlertDialog show() { alert.owner.visible = alert; return alert; }
    }
}
class ActivityCompat {
    static void recreate(BridgeActivity owner) { owner.restarts++; }
}
class EdgeToEdge { static void enable(BridgeActivity owner) {} }
class FuryProfilePlugin {}
class FuryFocusPlugin {}
class FuryThermalPlugin {}
class FuryHapticsPlugin {}
class RenderProcessGoneDetail {}
class R {
    static class string { static final int app_name = 1, renderer_lost = 2, reopen_game = 3, close_game = 4; }
}
