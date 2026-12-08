import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Main entry-point class for running Garment Passport directly from VS Code.
 *
 * Run in VS Code:
 *  - Press F5 (uses .vscode/launch.json), OR
 *  - Click "Run Code" (Code Runner) on Main.ts, OR
 *  - Run in terminal: npx tsx Main.ts
 */
export class Main {
  private static readonly PROJECT_ROOT = process.cwd();
  private static readonly IS_WINDOWS = process.platform === 'win32';

  private static runCommand(command: string, args: string[]): Promise<number> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: Main.PROJECT_ROOT,
        stdio: 'inherit',
        shell: Main.IS_WINDOWS,
      });
      child.on('error', reject);
      child.on('close', (code) => resolve(code ?? 0));
    });
  }

  public static async main(): Promise<void> {
    console.log('============================================================');
    console.log('  GARMENT PASSPORT — Enterprise DPP & ESG Platform Launcher ');
    console.log('============================================================');

    const nodeModulesPath = path.join(Main.PROJECT_ROOT, 'node_modules');
    if (!fs.existsSync(nodeModulesPath)) {
      console.log('\n[1/2] Installing project dependencies (npm install)...');
      const npmCmd = Main.IS_WINDOWS ? 'npm.cmd' : 'npm';
      const installCode = await Main.runCommand(npmCmd, ['install']);
      if (installCode !== 0) {
        console.error('Dependency installation failed with exit code:', installCode);
        process.exit(installCode);
      }
    } else {
      console.log('\n[1/2] Dependencies detected in node_modules.');
    }

    console.log('[2/2] Merging Express API backend + Vite React frontend on http://localhost:3000 ...\n');
    const npxCmd = Main.IS_WINDOWS ? 'npx.cmd' : 'npx';
    const exitCode = await Main.runCommand(npxCmd, ['tsx', 'server.ts']);
    process.exit(exitCode);
  }
}

Main.main().catch((err) => {
  console.error('Failed to launch Garment Passport:', err);
  process.exit(1);
});
