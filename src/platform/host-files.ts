import type { HostClient } from '@openchamber/sdk';
import { sourceTranslate, type Translate } from '../shared/i18n.ts';
import { DATA_DIR, GLOBAL_PATH, LIBRARY_PATH, type Files } from '../core/types.ts';

const identity: Translate = sourceTranslate;
const errorCode = (error: unknown): unknown => error && typeof error === 'object' && 'code' in error ? error.code : undefined;
type Operation = 'read' | 'write' | 'list';
const targetLabel = (path: string, operation: Operation, t: Translate): string => {
  if (path === GLOBAL_PATH) return t('全局规则');
  if (path === LIBRARY_PATH) return t('方案库');
  if (path === `${DATA_DIR}/backups` && operation === 'list') return t('备份列表');
  if (path.startsWith(`${DATA_DIR}/backups/`)) return t('备份文件');
  if (path.startsWith(`${DATA_DIR}/exports/`)) return t('导出文件');
  return operation === 'list' ? t('文件列表') : t('文件');
};
const hostErrorMessage = (error: unknown, t: Translate): string => {
  const code = errorCode(error);
  if (code === 'NOT_GRANTED') return t('请在设置 → 扩展中允许“规则方案”访问声明的规则文件与方案目录。');
  if (code === 'DENIED') return t('文件权限不足，请检查规则文件或方案目录的权限。');
  if (code === 'HOST_TIMEOUT') return t('宿主响应超时，请重新读取文件以确认实际状态，再继续操作。');
  if (code === 'BAD_PATH') return t('目标路径不在授权范围内，或符号链接指向了其他目录。');
  if (code === 'HOST_REJECTED') {
    const message = error instanceof Error ? error.message : '';
    // A generic host failure is not evidence of the old (pre-2.7) path bug.
    if (!message || message === 'Extension operation failed.' || message === 'File operation failed.') {
      return t('OpenChamber 文件接口返回异常，未提供具体原因。请重新读取；持续失败时重新加载面板。');
    }
  }
  return error instanceof Error ? error.message : t('操作未完成，请重试。');
};

export class FileOperationError extends Error {
  readonly code: unknown;
  constructor(operation: Operation, path: string, cause: unknown, t: Translate = identity) {
    const action = operation === 'write' ? t('写入') : t('读取');
    super(t('{action}{target}失败：{reason}{suffix}', {
      action,
      target: targetLabel(path, operation, t),
      reason: hostErrorMessage(cause, t),
      suffix: operation === 'write' ? t(' 写入结果尚未确认，请先重新读取实际状态，勿直接重复写入。') : '',
    }), { cause });
    this.name = 'FileOperationError';
    this.code = errorCode(cause);
  }
}

export const hostFiles = (host: HostClient, t: Translate = identity): Files => {
  return {
    async read(path) {
      try { return (await host.readFile(path)).content; }
      catch (error) { if (errorCode(error) === 'NOT_FOUND') return null; throw new FileOperationError('read', path, error, t); }
    },
    async write(path, content) {
      try { await host.writeFile(path, content); }
      catch (error) { throw new FileOperationError('write', path, error, t); }
    },
    async list(path) {
      try { return (await host.listDir(path)).entries.filter(entry => entry.kind === 'file').map(entry => entry.name); }
      catch (error) { if (errorCode(error) === 'NOT_FOUND') return []; throw new FileOperationError('list', path, error, t); }
    },
  };
};
export const explainError = (error: unknown, t: Translate = identity): string => error instanceof FileOperationError ? error.message : hostErrorMessage(error, t);
