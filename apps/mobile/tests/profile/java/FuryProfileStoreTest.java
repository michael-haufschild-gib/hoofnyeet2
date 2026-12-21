package invalid.kiln.fury.offline;

import java.io.IOException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public final class FuryProfileStoreTest {
    private static final String GAME = "hoof-and-yeet:fury";
    private static final String OLD = GAME + ":v1";
    private static final String MAP = GAME + ":keyboard";
    private static final String MOTOR = GAME + ":vibration";
    private static final String BOOT = "kiln:boot";
    private static final String FIRST = "{\"version\":20,\"data\":{\"pony\":\"🐴\"}}";
    private static final String NEXT = "{\"version\":20,\"data\":{\"stop\":12}}";
    private static final String KEYS = "{\"version\":2,\"data\":{}}";
    private static final String TOKEN = "{\"version\":1,\"data\":{}}";
    private static final String OFF = "{\"version\":1,\"data\":{\"enabled\":false}}";

    private static final class Keys implements FuryProfileStore.Settings {
        final HashMap<String, byte[]> values = new HashMap<>();
        int attempts;
        boolean reject;
        boolean failEarly;
        public byte[] read(String key) { return values.get(key); }
        public void write(String key, byte[] bytes) throws IOException {
            attempts++;
            if (failEarly) throw new IOException("Not written");
            values.put(key, bytes);
            if (reject) throw new IOException("Settings sync failed");
        }
    }

    private static void expect(Object actual, Object expected) {
        if (!Objects.equals(actual, expected)) throw new AssertionError("Unexpected profile result");
    }

    private static FuryProfileStore.Entry item(FuryProfileStore.Snapshot snapshot, String key) {
        return snapshot.records.stream().filter(row -> row.key.equals(key)).findFirst().orElseThrow();
    }

    private static void refused(FuryProfileStore store) throws IOException {
        try {
            store.load();
            throw new AssertionError("Invalid profile became writable");
        } catch (IOException expected) {
            // A partial read must never authorize a write.
        }
    }

    private static void contract(Path home, Path input) throws Exception {
        var store = new FuryProfileStore(home, new Keys());
        var loaded = store.load();
        var keys = new HashSet<String>();
        var cases = Files.readAllLines(input);
        expect(cases.size(), 13);
        long revision = 0;
        for (var line : cases) {
            String[] row = line.split("\t");
            keys.add(row[1]);
            String status = store.commit(loaded.generation, row[1], row[2], ++revision);
            if (!row[0].equals(status)) {
                throw new AssertionError("Check native guard for " + row[1] + " at case " + revision);
            }
        }
        expect(keys.size(), loaded.records.size());
        for (var entry : loaded.records) expect(keys.contains(entry.key), true);
    }

    private static void generations(Path home) throws Exception {
        Files.writeString(home.resolve("legacy.kv"), "legacy");
        var first = new FuryProfileStore(home, new Keys());
        var fresh = first.load();
        expect(fresh.records.size(), 5);
        expect(item(fresh, GAME).revision, 0L);
        expect(item(fresh, OLD).text, "legacy");
        for (String key : new String[] { GAME, MAP, BOOT, MOTOR }) expect(item(fresh, key).text, null);
        String old = fresh.generation;
        expect(first.commit(old, GAME, FIRST, 1), "ok");
        var other = new FuryProfileStore(home, new Keys());
        String token = other.load().generation;
        expect(old.equals(token), false);
        expect(first.commit(old, BOOT, TOKEN, 4), "blocked");
        expect(other.commit(old, GAME, NEXT, 2), "blocked");
        expect(other.commit(token, GAME, FIRST, 1), "ok");
        expect(other.commit(token, GAME, NEXT, 1), "blocked");
        expect(other.commit(token, GAME, NEXT, 0), "blocked");
        expect(other.commit(token, GAME, NEXT, 9007199254740992L), "blocked");
        expect(other.commit(token, GAME, null, 3), "blocked");
        expect(other.commit(token, GAME, TOKEN, 3), "blocked");
        expect(other.commit(token, GAME, NEXT.replace("20", "21"), 3), "blocked");
        expect(other.commit(token, BOOT, KEYS, 4), "blocked");
        expect(other.commit(token, BOOT, null, 4), "blocked");
        expect(other.commit(token, OLD, FIRST, 4), "blocked");
        expect(other.commit(token, "../other", FIRST, 4), "blocked");
        expect(other.commit(token, BOOT, TOKEN, 4), "ok");
        expect(other.commit(token, GAME, NEXT, 3), "ok");
        var reload = other.load();
        expect(item(reload, BOOT).text, TOKEN);
        expect(item(reload, GAME).revision, 3L);
        expect(item(reload, GAME).text, NEXT);
        expect(other.commit(token, GAME, FIRST, 5), "blocked");
        expect(other.commit(reload.generation, GAME, FIRST, 2), "blocked");
    }

    private static void preferences(Path home) throws Exception {
        Keys keys = new Keys();
        var store = new FuryProfileStore(home, keys);
        String gen = store.load().generation;
        keys.reject = true;
        expect(store.commit(gen, MAP, KEYS, 1), "blocked");
        keys.reject = false;
        expect(store.commit(gen, MAP, KEYS, 1), "ok");
        expect(keys.attempts, 2);
        expect(item(store.load(), MAP).text, KEYS);
        gen = store.load().generation;
        Object jsonNull = new Object();
        expect(store.commitRequest(gen, MAP, null, jsonNull, 2), "blocked");
        expect(store.commitRequest(gen, MAP, false, jsonNull, 2), "blocked");
        expect(store.commitRequest(gen, MAP, jsonNull, jsonNull, 2), "ok");
        for (Object invalid : new Object[] { true, -1, 1.5, Double.NaN, 9007199254740992L, "2" }) {
            expect(FuryProfileStore.revision(invalid), 0L);
        }
        expect(FuryProfileStore.revision(9007199254740991L), 9007199254740991L);
        var after = new FuryProfileStore(home, keys).load();
        expect(item(after, MAP).revision, 2L);
        expect(item(after, MAP).text, null);
        expect(item(after, MAP).wireText(jsonNull), jsonNull);
        gen = store.load().generation;
        keys.reject = true;
        expect(store.commit(gen, MAP, KEYS, 3), "blocked");
        keys.reject = false;
        keys.failEarly = true;
        expect(store.commit(gen, MAP, null, 4), "blocked");
        keys.failEarly = false;
        expect(store.commit(gen, MAP, null, 4), "ok");
        expect(item(store.load(), MAP).revision, 4L);
        keys.values.put(MAP, new byte[] { 7 });
        var invalid = store.load();
        expect(item(invalid, MAP).blocked, true);
        expect(store.commit(invalid.generation, MAP, KEYS, 7), "blocked");
        expect(store.commit(invalid.generation, GAME, FIRST, 6), "ok");
        expect(keys.values.get(MAP).length, 1);
    }

    private static void vibration(Path home) throws Exception {
        var settings = new Keys();
        var first = new FuryProfileStore(home, settings);
        String original = first.load().generation;
        expect(first.commit(original, MAP, KEYS, 1), "ok");
        expect(first.commit(original, MOTOR, null, 2), "blocked");
        expect(first.commit(original, MOTOR, KEYS, 2), "blocked");
        settings.reject = true;
        expect(first.commit(original, MOTOR, OFF, 2), "blocked");
        settings.reject = false;
        expect(first.commit(original, MOTOR, OFF, 2), "ok");
        expect(settings.attempts, 3);
        var owner = new FuryProfileStore(home, settings);
        var loaded = owner.load();
        expect(item(loaded, MAP).text, KEYS);
        expect(item(loaded, MOTOR).text, OFF);
        expect(item(loaded, MOTOR).revision, 2L);
        String on = OFF.replace("false", "true");
        expect(first.commit(original, MOTOR, on, 3), "blocked");
        expect(owner.commit(loaded.generation, MOTOR, on, 2), "blocked");
        expect(owner.commit(loaded.generation, MOTOR, on, 3), "ok");
        expect(item(owner.load(), MOTOR).text, on);
        settings.values.put(MOTOR, settings.values.get(MAP));
        var damaged = owner.load();
        expect(item(damaged, MOTOR).blocked, true);
        expect(owner.commit(damaged.generation, MOTOR, OFF, 4), "blocked");
        expect(owner.commit(damaged.generation, GAME, FIRST, 5), "ok");
        expect(item(owner.load(), MAP).text, KEYS);
    }

    private static void revisions(Path home) throws Exception {
        var store = new FuryProfileStore(home, new Keys());
        expect(store.commit(store.load().generation, GAME, FIRST, 1), "ok");
        Path path = home.resolve("progress.kv");
        byte[] original = Files.readAllBytes(path);
        int field = 32 + ("HY1\n" + GAME + "\n1\n{\"version\":").length();
        for (String version : new String[] { "21", "19" }) {
            byte[] bytes = original.clone();
            bytes[field] = (byte) version.charAt(0);
            bytes[field + 1] = (byte) version.charAt(1);
            byte[] checksum = MessageDigest.getInstance("SHA-256").digest(Arrays.copyOfRange(bytes, 32, bytes.length));
            System.arraycopy(checksum, 0, bytes, 0, 32);
            Files.write(path, bytes);
            var loaded = store.load();
            boolean future = version.equals("21");
            expect(item(loaded, GAME).blocked, future);
            expect(store.commit(loaded.generation, GAME, NEXT, 2), future ? "blocked" : "ok");
            expect(Arrays.equals(Files.readAllBytes(path), bytes), future);
        }
        var live = store.load();
        Files.setPosixFilePermissions(path, Set.of(PosixFilePermission.OWNER_READ));
        expect(store.commit(live.generation, GAME, FIRST, 3), "blocked");
        Files.delete(path);
        refused(store);
        expect(Files.exists(path), false);
    }

    private static void guards(Path home) throws Exception {
        var store = new FuryProfileStore(home, new Keys());
        var path = home.resolve("progress.kv");
        String gen = store.load().generation;
        expect(store.commit(gen, GAME, FIRST, 1), "ok");
        byte[] original = Files.readAllBytes(path);
        Path external = Files.createDirectory(home.resolve("external"));
        var writer = new FuryProfileStore(external, new Keys());
        expect(writer.commit(writer.load().generation, GAME, NEXT, 1), "ok");
        Path change = external.resolve("progress.kv");
        Files.write(path, Files.readAllBytes(change));
        expect(store.commit(gen, GAME, FIRST, 10), "blocked");
        expect(Arrays.equals(Files.readAllBytes(change), Files.readAllBytes(path)), true);
        Files.write(path, original);
        Files.createDirectory(home.resolve("progress.kv.previous"));
        expect(store.commit(gen, GAME, NEXT, 2), "blocked");
        expect(Arrays.equals(Files.readAllBytes(path), original), true);
        Files.delete(home.resolve("progress.kv.previous"));
        Files.writeString(path, "unrecognized");
        refused(store);
        Files.write(path, original);
        expect(store.commit(gen, GAME, NEXT, 3), "blocked");
        original[original.length - 2] ^= 1;
        Files.write(path, original);
        refused(store);
        Files.delete(path);
        Files.createLink(path, change);
        refused(store);
        Files.delete(path);
        Files.createSymbolicLink(path, change);
        refused(store);
    }

    private static void quota(Path home) throws Exception {
        int[] calls = { 0 };
        var store = new FuryProfileStore(home, new Keys(), (path, bytes) -> {
            if (++calls[0] == 3) throw new FileSystemException(path.toString(), null, "No space left on device");
            FuryProfileStore.replace(path, bytes);
        });
        var gen = store.load().generation;
        expect(store.commit(gen, GAME, FIRST, 1), "ok");
        byte[] original = Files.readAllBytes(home.resolve("progress.kv"));
        expect(store.commit(gen, GAME, NEXT, 2), "quota");
        expect(Arrays.equals(Files.readAllBytes(home.resolve("progress.kv")), original), true);
        expect(store.commit(gen, GAME, NEXT, 2), "ok");
        expect(Arrays.equals(Files.readAllBytes(home.resolve("progress.kv.previous")), original), true);
    }

    private static void stop(Path home, String when) throws Exception {
        var store = new FuryProfileStore(home, new Keys(), (path, bytes) -> {
            if (path.endsWith("progress.kv") && when.equals("before")) Runtime.getRuntime().halt(71);
            FuryProfileStore.replace(path, bytes);
            if (path.endsWith("progress.kv")) Runtime.getRuntime().halt(72);
        });
        store.commit(store.load().generation, GAME, NEXT, 2);
        throw new AssertionError("Child never hit the interruption");
    }

    private static void recovery(Path home) throws Exception {
        var store = new FuryProfileStore(home, new Keys());
        expect(store.commit(store.load().generation, GAME, FIRST, 1), "ok");
        byte[] original = Files.readAllBytes(home.resolve("progress.kv"));
        for (String phase : new String[] { "before", "after" }) {
            var child = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-cp", System.getProperty("java.class.path"), FuryProfileStoreTest.class.getName(),
                home.toString(), phase).inheritIO().start();
            expect(child.waitFor(), phase.equals("before") ? 71 : 72);
            var live = item(store.load(), GAME);
            expect(live.text, phase.equals("before") ? FIRST : NEXT);
            expect(Arrays.equals(Files.readAllBytes(home.resolve("progress.kv.previous")), original), true);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 2) {
            stop(Path.of(args[0]), args[1]);
            return;
        }
        Path parent = Files.createTempDirectory("fury-java-");
        try {
            if (args.length == 1) contract(parent.resolve("contract"), Path.of(args[0]));
            generations(Files.createDirectory(parent.resolve("generations")));
            preferences(Files.createDirectory(parent.resolve("preferences")));
            vibration(Files.createDirectory(parent.resolve("vibration")));
            revisions(Files.createDirectory(parent.resolve("revisions")));
            guards(Files.createDirectory(parent.resolve("guards")));
            quota(Files.createDirectory(parent.resolve("quota")));
            recovery(Files.createDirectory(parent.resolve("recovery")));
            System.out.println("Java profile passed: generations, preferences, guards, quota, process restart");
        } finally {
            try (var paths = Files.walk(parent)) {
                for (var file : paths.sorted(java.util.Comparator.reverseOrder()).toList()) Files.delete(file);
            }
        }
    }
}
