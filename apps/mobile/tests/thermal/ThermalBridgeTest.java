import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class ThermalBridgeTest {
    private static void check(boolean ok, String detail) {
        if (!ok) throw new AssertionError(detail);
    }

    private static JSObject start(FuryThermalPlugin plugin) {
        PluginCall call = new PluginCall();
        plugin.start(call);
        check(call.reply != null, "snapshot returned");
        return call.reply;
    }

    public static void main(String[] args) {
        for (int sdk = 26; sdk < 29; sdk++) {
            Build.VERSION.SDK_INT = sdk;
            var older = new FuryThermalPlugin();
            older.handleOnResume();
            check(start(older).state.equals("unknown"), "unsupported Android");
            check(older.context.lookups == 0 && older.events.isEmpty(), "no unsupported service access");
        }
        Build.VERSION.SDK_INT = 29;
        var plugin = new FuryThermalPlugin();
        var power = plugin.context.power;
        power.status = 3;
        plugin.handleOnResume();
        check(power.listener == null, "wait for JS subscription");
        var snapshot = start(plugin);
        check(snapshot.state.equals("serious") && snapshot.sequence == 1, "hot launch");
        var first = power.listener;
        plugin.handleOnResume();
        check(start(plugin).sequence == 1 && power.registrations == 1, "single subscription");
        first.onThermalStatusChanged(0);
        check(plugin.events.equals(List.of("serious")), "ignore stale initial callback");
        for (int value : List.of(4, 5, 6, 2, 1, 0, 99)) {
            power.status = value;
            first.onThermalStatusChanged(value);
        }
        check(plugin.events.equals(List.of("serious", "critical", "moderate", "fair", "nominal", "unknown")),
            "deduplicated OS states");
        plugin.handleOnPause();
        check(power.listener == null, "detach on pause");
        power.status = 1;
        plugin.handleOnResume();
        check(plugin.events.getLast().equals("fair") && plugin.latest == 7, "fresh foreground snapshot");
        int reads = power.reads;
        power.status = 3;
        first.onThermalStatusChanged(3);
        check(power.reads == reads, "retired observer cannot sample again");
        plugin.stop(new PluginCall());
        plugin.handleOnPause();
        plugin.handleOnResume();
        check(power.listener == null && plugin.latest == 7, "stopped subscription stays stopped");
        start(plugin);
        var last = power.listener;
        plugin.handleOnDestroy();
        check(power.listener == null, "renderer loss releases listener");
        last.onThermalStatusChanged(0);
        check(plugin.latest == 8, "destroyed bridge stays silent");
        unavailable();
        System.out.println("Android thermal bridge passed");
    }

    private static void unavailable() {
        var plugin = new FuryThermalPlugin();
        var power = plugin.context.power;
        check(start(plugin).state.equals("unknown"), "cold page before resume");
        power.offline = true;
        plugin.handleOnResume();
        check(plugin.events.equals(List.of("unknown")), "unavailable service");
        plugin.handleOnPause();
        power.offline = false;
        power.status = -1;
        plugin.handleOnResume();
        check(plugin.events.equals(List.of("unknown", "unknown")), "read failure on return");
        power.status = 0;
        power.listener.onThermalStatusChanged(0);
        check(plugin.events.getLast().equals("nominal"), "recovers without polling");
        plugin.handleOnDestroy();
    }
}

class PowerManager {
    interface OnThermalStatusChangedListener { void onThermalStatusChanged(int status); }
    static final int THERMAL_STATUS_NONE = 0, THERMAL_STATUS_LIGHT = 1, THERMAL_STATUS_MODERATE = 2,
        THERMAL_STATUS_SEVERE = 3, THERMAL_STATUS_CRITICAL = 4, THERMAL_STATUS_EMERGENCY = 5,
        THERMAL_STATUS_SHUTDOWN = 6;
    boolean offline;
    int status, reads, registrations;
    OnThermalStatusChangedListener listener;
    int getCurrentThermalStatus() {
        reads++;
        if (status < 0) throw new IllegalStateException();
        return status;
    }
    void addThermalStatusListener(OnThermalStatusChangedListener value) {
        if (offline) throw new IllegalStateException();
        if (listener != null) throw new AssertionError("duplicate listener");
        listener = value;
        registrations++;
    }
    void removeThermalStatusListener(OnThermalStatusChangedListener value) {
        if (listener != value) throw new AssertionError("wrong listener");
        listener = null;
    }
}

class Context {
    final PowerManager power = new PowerManager();
    int lookups;
    PowerManager getSystemService(Class<PowerManager> type) { lookups++; return power; }
}

class Plugin {
    final Context context = new Context();
    final List<String> events = new ArrayList<>();
    long latest;
    Context getContext() { return context; }
    void execute(Runnable callback) { callback.run(); }
    void notifyListeners(String event, JSObject data) {
        if (!event.equals("thermalChange") || data.sequence <= latest) throw new AssertionError(event);
        latest = data.sequence;
        events.add(data.state);
    }
    protected void handleOnResume() {}
    protected void handleOnPause() {}
    protected void handleOnDestroy() {}
}

class PluginCall {
    JSObject reply;
    void resolve() {}
    void resolve(JSObject value) { reply = value; }
}

class JSObject {
    long sequence;
    String state;
    JSObject put(String key, String value) {
        if (!key.equals("state")) throw new AssertionError(key);
        state = value;
        return this;
    }
    JSObject put(String key, long value) {
        if (!key.equals("sequence")) throw new AssertionError(key);
        sequence = value;
        return this;
    }
}

class Handler { Handler(Looper main) {} void post(Runnable callback) { callback.run(); } }
class Looper { static Looper getMainLooper() { return new Looper(); } }
class Build { static class VERSION { static int SDK_INT; } }
class Log { static void w(String tag, String reason, Throwable error) {} }
@interface CapacitorPlugin { String name(); }
@interface PluginMethod {}
@interface RequiresApi { int value(); }
