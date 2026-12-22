import java.util.ArrayList;
import java.util.List;

public class ThermalBridgeTest {
    private static void check(boolean ok, String detail) {
        if (!ok) throw new AssertionError(detail);
    }

    private static JSObject start(FuryThermalPlugin plugin) {
        PluginCall call = new PluginCall();
        plugin.start(call);
        check(call.reply != null && call.reply.saving != null, "snapshot returned with saver mode");
        return call.reply;
    }

    public static void main(String[] args) {
        for (int sdk = 26; sdk < 29; sdk++) saverOnly(sdk);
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
        Build.VERSION.SDK_INT = 37;
        joined();
        independentFailures();
        delayedBridge();
        System.out.println("Android thermal bridge passed");
    }

    private static void saverOnly(int sdk) {
        Build.VERSION.SDK_INT = sdk;
        var plugin = new FuryThermalPlugin();
        var context = plugin.context;
        var power = context.power;
        boolean initial = sdk == 27;
        power.saving = initial;
        plugin.handleOnResume();
        var first = start(plugin);
        check(first.state.equals("unknown") && first.sequence == 1 && first.saving == initial,
            "unsupported heat still reports Battery Saver");
        power.saving = !initial;
        context.change();
        check(plugin.events.equals(List.of("unknown", "unknown")) && plugin.modes.equals(List.of(initial, !initial)),
            "saver transitions without thermal data");
        check(context.lookups == 1 && context.subscriptions == 1 && power.listener == null
            && power.registrations == 0 && power.reads == 0, "no unsupported thermal access");
        plugin.handleOnDestroy();
        check(context.receiver == null, "old Android releases receiver");
    }

    private static void joined() {
        var plugin = new FuryThermalPlugin();
        var context = plugin.context;
        var power = context.power;
        power.saving = true;
        power.status = 4;
        var cold = start(plugin);
        check(cold.sequence == 0 && cold.state.equals("unknown") && cold.saving
            && context.receiver == null && power.listener == null, "sample before resume without attaching");
        plugin.handleOnResume();
        var first = start(plugin);
        var retired = context.receiver;
        check(first.sequence == 1 && first.state.equals("critical") && first.saving
            && context.subscriptions == 1 && power.registrations == 1, "hot launch in saver mode");
        int reads = power.modeReads;
        power.saving = false;
        retired.onReceive(context, new Intent("other"));
        check(power.modeReads == reads, "ignore unrelated broadcast");
        context.change();
        context.change();
        power.status = 1;
        power.saving = true;
        power.listener.onThermalStatusChanged(4);
        context.change();
        check(plugin.latest == 3 && plugin.events.equals(List.of("critical", "critical", "fair"))
            && plugin.modes.equals(List.of(true, false, true)), "fresh state pair once per real transition");

        plugin.handleOnPause();
        check(context.receiver == null, "pause releases receiver");
        power.saving = false;
        plugin.handleOnResume();
        check(plugin.latest == 4 && !plugin.modes.getLast(), "saver changed in background");
        reads = power.modeReads;
        retired.onReceive(context, new Intent(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
        check(reads == power.modeReads, "retired receiver stays silent after reattach");
        plugin.stop(new PluginCall());
        plugin.handleOnPause();
        plugin.handleOnResume();
        check(context.receiver == null && context.subscriptions == 2, "stop outlasts foreground change");
        start(plugin);
        check(context.subscriptions == 3 && plugin.latest == 5, "restart resamples");
        plugin.handleOnDestroy();
        check(context.receiver == null && power.listener == null, "destroy closes both");
    }

    private static void independentFailures() {
        var plugin = new FuryThermalPlugin();
        var context = plugin.context;
        var power = context.power;
        power.saving = true;
        context.missing = true;
        plugin.handleOnResume();
        var absent = start(plugin);
        check(!absent.saving && absent.state.equals("unknown") && start(plugin).sequence == 1,
            "service absent without duplicate reports");
        context.missing = false;
        context.denyReceiver = true;
        check(start(plugin).saving && context.receiver == null, "read even if receiver registration failed");
        power.failSaver = true;
        power.status = 3;
        power.listener.onThermalStatusChanged(3);
        check(plugin.events.getLast().equals("serious") && plugin.modes.getLast(),
            "saver read failure retains last mode and allows heat updates");
        power.failSaver = false;
        power.saving = false;
        check(!start(plugin).saving && plugin.latest == 4, "explicit snapshot recovers without polling");
        plugin.handleOnPause();

        context.denyReceiver = false;
        power.offline = true;
        plugin.handleOnResume();
        power.saving = true;
        context.change();
        check(plugin.events.getLast().equals("unknown") && plugin.modes.getLast() && plugin.latest == 6,
            "saver changes with thermal registration unavailable");
        plugin.handleOnPause();
        power.offline = false;
        power.status = -1;
        plugin.handleOnResume();
        power.saving = false;
        context.change();
        check(plugin.events.getLast().equals("unknown") && !plugin.modes.getLast() && plugin.latest == 8,
            "saver changes with thermal reading unavailable");
        var last = context.receiver;
        var listener = power.listener;
        context.failRemoval = power.failRemoval = true;
        plugin.handleOnDestroy();
        check(context.receiver == null && power.listener == null, "failed removal still closes both");
        int reads = power.modeReads;
        last.onReceive(context, new Intent(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
        listener.onThermalStatusChanged(4);
        check(power.modeReads == reads, "failed cleanup leaves inert observers");
    }

    private static void delayedBridge() {
        var plugin = new FuryThermalPlugin();
        plugin.defer = true;
        plugin.handleOnResume();
        start(plugin);
        plugin.handleOnPause();
        plugin.context.power.saving = true;
        plugin.handleOnResume();
        plugin.drain();
        check(plugin.latest == 2 && plugin.modes.equals(List.of(true)), "drop queued pre-pause delivery");
        plugin.context.power.saving = false;
        plugin.context.change();
        plugin.stop(new PluginCall());
        start(plugin);
        plugin.drain();
        check(plugin.latest == 4 && plugin.modes.equals(List.of(true, false)), "drop delivery queued before stop");
        plugin.context.power.saving = true;
        plugin.context.change();
        plugin.handleOnDestroy();
        plugin.drain();
        check(plugin.latest == 4, "destroy invalidates queued delivery");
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
    static final String ACTION_POWER_SAVE_MODE_CHANGED = "android.os.action.POWER_SAVE_MODE_CHANGED";
    boolean offline, saving, failSaver, failRemoval;
    int status, reads, registrations, modeReads;
    OnThermalStatusChangedListener listener;
    boolean isPowerSaveMode() {
        modeReads++;
        if (failSaver) throw new IllegalStateException();
        return saving;
    }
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
        if (failRemoval) throw new IllegalStateException();
    }
}

abstract class BroadcastReceiver { public abstract void onReceive(Context context, Intent intent); }
record Intent(String action) { String getAction() { return action; } }
record IntentFilter(String action) {}

class Context {
    final PowerManager power = new PowerManager();
    int lookups, subscriptions;
    boolean missing, denyReceiver, failRemoval;
    BroadcastReceiver receiver;
    Intent registerReceiver(BroadcastReceiver value, IntentFilter filter) {
        if (!PowerManager.ACTION_POWER_SAVE_MODE_CHANGED.equals(filter.action()) || receiver != null)
            throw new AssertionError("invalid subscription");
        if (denyReceiver) throw new SecurityException();
        receiver = value;
        subscriptions++;
        return null;
    }
    void unregisterReceiver(BroadcastReceiver value) {
        if (receiver != value) throw new AssertionError("wrong receiver");
        receiver = null;
        if (failRemoval) throw new IllegalStateException();
    }
    void change() { receiver.onReceive(this, new Intent(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)); }
    PowerManager getSystemService(Class<PowerManager> type) { lookups++; return missing ? null : power; }
}

class Plugin {
    final Context context = new Context();
    final List<String> events = new ArrayList<>();
    final List<Boolean> modes = new ArrayList<>();
    final List<Runnable> pending = new ArrayList<>();
    boolean defer;
    long latest;
    Context getContext() { return context; }
    void execute(Runnable callback) {
        if (defer) pending.add(callback);
        else callback.run();
    }
    void drain() { while (!pending.isEmpty()) pending.removeFirst().run(); }
    void notifyListeners(String event, JSObject data) {
        if (!event.equals("thermalChange") || data.sequence <= latest) throw new AssertionError(event);
        latest = data.sequence;
        if (data.saving == null) throw new AssertionError("missing saver mode");
        events.add(data.state);
        modes.add(data.saving);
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
    Boolean saving;
    JSObject put(String key, boolean value) {
        if (!key.equals("saving")) throw new AssertionError(key);
        saving = value;
        return this;
    }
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
