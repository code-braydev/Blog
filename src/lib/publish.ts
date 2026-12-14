import { execFileSync } from 'node:child_process';

export interface PublishResult {
  ok: boolean;
  branch?: string;
  committed?: boolean;
  pushed?: boolean;
  hookFired?: boolean;
  message: string;
}

// Los argumentos van separados (sin shell): nada del mensaje se ejecuta.
function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

// Lo único que sube el botón Publicar. El código y los borradores no se tocan.
const CONTENT_PATHS = ['src/content/posts', 'public/articulos'];

function changedPaths(): string[] {
  try {
    return CONTENT_PATHS.filter((p) => git('status', '--porcelain', '--', p).length > 0);
  } catch {
    return [];
  }
}

function signalVercelHook(): boolean {
  const hook = import.meta.env.VERCEL_DEPLOY_HOOK as string | undefined;
  if (!hook) return false;
  try {
    fetch(hook, { method: 'POST' }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function publishToGit(opts?: { message?: string }): PublishResult {
  try {
    git('rev-parse', '--is-inside-work-tree');
  } catch {
    return { ok: false, message: 'No es un repositorio git. Configúralo una vez (git init/remote).' };
  }

  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');

  const paths = changedPaths();
  const committed = paths.length > 0;

  if (committed) {
    const message = opts?.message?.trim() || '📝 publicar: contenido nuevo';
    const identity: string[] = [];
    if (import.meta.env.GIT_NAME) identity.push('-c', `user.name=${import.meta.env.GIT_NAME}`);
    if (import.meta.env.GIT_EMAIL) identity.push('-c', `user.email=${import.meta.env.GIT_EMAIL}`);

    try {
      git('add', '-A', '--', ...paths);
      git(...identity, 'commit', '-m', message, '--', ...paths);
    } catch (e) {
      return { ok: false, branch, committed: false, message: `Commit falló: ${String(e).slice(0, 300)}` };
    }
  }

  // Se hace push aunque no haya commit nuevo: puede haber quedado uno sin subir
  let pushed = false;
  try {
    git('push');
    pushed = true;
  } catch {
    try {
      git('push', '-u', 'origin', branch);
      pushed = true;
    } catch (e) {
      const hookFired = signalVercelHook();
      return {
        ok: false,
        branch,
        committed,
        pushed: false,
        hookFired,
        message: `Guardado en tu PC, pero el push falló (¿falta remote?). ${String(e).slice(0, 300)}`,
      };
    }
  }

  const hookFired = signalVercelHook();
  return {
    ok: true,
    branch,
    committed,
    pushed,
    hookFired,
    message: `Publicado en ${branch}. Vercel se encargará del build.`,
  };
}

export function publishStatus(): { dirty: boolean; branch?: string; remote?: string } {
  try {
    const dirty = changedPaths().length > 0;
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    let remote = '';
    try {
      remote = git('config', '--get', 'remote.origin.url');
    } catch {
      remote = '';
    }
    return { dirty, branch, remote };
  } catch {
    return { dirty: false };
  }
}