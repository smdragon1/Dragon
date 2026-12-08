import java.io.File;
import java.io.IOException;
import java.util.List;

/**
 * VS Code One-Click Java Launcher for Garment Passport.
 *
 * Open this file in VS Code and click "Run" above main(String[] args).
 * It installs Node dependencies if missing, then boots the unified
 * Express API + React/Vite frontend + PostgreSQL server on http://localhost:3000.
 */
public class Main {

    public static void main(String[] args) {
        System.out.println("============================================================");
        System.out.println("  GARMENT PASSPORT — VS Code Unified Application Launcher   ");
        System.out.println("============================================================");

        boolean isWindows = System.getProperty("os.name").toLowerCase().contains("win");
        File projectRoot = new File(System.getProperty("user.dir"));
        File nodeModules = new File(projectRoot, "node_modules");

        try {
            if (!nodeModules.exists()) {
                System.out.println("\n[1/2] Installing dependencies via npm install...");
                int installCode = execute(projectRoot, isWindows
                        ? List.of("cmd", "/c", "npm", "install")
                        : List.of("npm", "install"));
                if (installCode != 0) {
                    System.err.println("npm install failed with exit code: " + installCode);
                    System.exit(installCode);
                }
            } else {
                System.out.println("\n[1/2] Dependencies verified in node_modules.");
            }

            System.out.println("[2/2] Starting unified backend + frontend server at http://localhost:3000 ...\n");
            int runCode = execute(projectRoot, isWindows
                    ? List.of("cmd", "/c", "npx", "tsx", "server.ts")
                    : List.of("npx", "tsx", "server.ts"));
            System.exit(runCode);
        } catch (IOException | InterruptedException e) {
            System.err.println("Error launching Garment Passport: " + e.getMessage());
            Thread.currentThread().interrupt();
            System.exit(1);
        }
    }

    private static int execute(File workingDir, List<String> command) throws IOException, InterruptedException {
        ProcessBuilder pb = new ProcessBuilder(command);
        pb.directory(workingDir);
        pb.inheritIO();
        Process process = pb.start();
        return process.waitFor();
    }
}
