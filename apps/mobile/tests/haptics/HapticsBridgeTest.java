import java.util.ArrayList;
import java.util.List;

public class HapticsBridgeTest {
    static void check(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }

    static boolean available(FuryHapticsPlugin plugin) {
        var call = new PluginCall();
        plugin.available(call);
        check(call.available != null, "missing hardware reply");
        return call.available;
    }

    public static void main(String[] args) {
        for (int sdk : new int[] { 26, 30, 31, 37 }) {
            Build.VERSION.SDK_INT = sdk;
            var device = new FuryHapticsPlugin();
            var view = device.bridge.view;
            device.handleOnResume();
            check(!available(device), "no motor");
            device.impact(new PluginCall());
            Handler.flush();
            check(view.count == 0, "missing motor never pulses");
            device.context.vibrator.present = true;
            check(available(device), "real motor");
            check(view.count == 0 && device.context.reads == 2, "discovery never vibrates");
            device.impact(new PluginCall());
            Handler.flush();
            check(view.count == 1 && device.context.reads == 2, "one OS request without reprobe");
            view.focused = false;
            device.impact(new PluginCall());
            Handler.flush();
            view.focused = true;
            device.impact(new PluginCall());
            device.handleOnPause();
            device.handleOnResume();
            Handler.flush();
            check(view.count == 1, "background and pending feedback suppressed");
            device.impact(new PluginCall());
            device.handleOnDestroy();
            Handler.flush();
            check(view.count == 1, "retired bridge");
        }
        var faulty = new FuryHapticsPlugin();
        faulty.context.denied = true;
        check(!available(faulty), "unavailable service");
        faulty.context.denied = false;
        faulty.context.vibrator.present = true;
        faulty.handleOnResume();
        check(available(faulty), "working at launch");
        faulty.bridge.view.denied = true;
        var refused = new PluginCall();
        faulty.impact(refused);
        faulty.impact(new PluginCall());
        Handler.flush();
        check(refused.rejected && faulty.bridge.view.count == 1, "one system failure stops queued impacts");
        System.out.println("Android haptic capability passed");
    }
}

class Context {
    final Vibrator vibrator = new Vibrator();
    boolean denied;
    int reads;
    <T> T getSystemService(Class<T> type) {
        reads++;
        if (denied) throw new SecurityException();
        if (Build.VERSION.SDK_INT < 31) return type.cast(vibrator);
        return type.cast(new VibratorManager(vibrator));
    }
}
class Vibrator {
    boolean present;
    boolean hasVibrator() { return present; }
}
record VibratorManager(Vibrator getDefaultVibrator) {}
class View {
    int count;
    boolean denied;
    boolean focused = true;
    boolean hasWindowFocus() { return focused; }
    boolean isShown() { return true; }
    boolean performHapticFeedback(int kind) {
        count++;
        if (denied) throw new SecurityException();
        return false;
    }
}
class Bridge {
    final View view = new View();
    View getWebView() { return view; }
}
class Plugin {
    final Bridge bridge = new Bridge();
    final Context context = new Context();
    Bridge getBridge() { return bridge; }
    Context getContext() { return context; }
    protected void handleOnResume() {}
    protected void handleOnPause() {}
    protected void handleOnDestroy() {}
}
class PluginCall {
    Boolean available;
    boolean rejected;
    void reject(String message, Exception error) { rejected = true; }
    void resolve(JSObject data) { available = data.supported; }
    void resolve() {}
    String getString(String key) { return "MEDIUM"; }
}
class JSObject {
    Boolean supported;
    JSObject put(String key, boolean value) {
        if (!key.equals("supported")) throw new AssertionError(key);
        supported = value;
        return this;
    }
}
class Handler {
    private static final List<Runnable> queue = new ArrayList<>();
    Handler(Looper main) {}
    void post(Runnable callback) { queue.add(callback); }
    static void flush() { queue.forEach(Runnable::run); queue.clear(); }
}
class HapticFeedbackConstants { static final int CONTEXT_CLICK = 6, LONG_PRESS = 0, KEYBOARD_TAP = 3; }
class Looper { static Looper getMainLooper() { return new Looper(); } }
class Build { static class VERSION { static int SDK_INT; } }
class Log { static void w(String tag, String reason, Throwable error) {} }
@interface CapacitorPlugin { String name(); }
@interface PluginMethod {}
@interface RequiresApi { int value(); }
