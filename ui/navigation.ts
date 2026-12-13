type SurfaceHost = { openSurface(surfaceId: string): Promise<void> };

const isEnglish = (locale?: string): boolean => {
  const raw = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '');
  return /^en\b/i.test(raw.trim());
};

const codeOf = (error: unknown): string => (
  error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
);

/** Both global tools open their single existing rail panel, regardless of chat scope. */
export async function openManager(
  host: SurfaceHost,
  panel: { id: string; name: string; locale?: string },
): Promise<void> {
  try {
    await host.openSurface(`plugin:${panel.id}`);
  } catch (error) {
    const code = codeOf(error);
    const en = isEnglish(panel.locale);
    if (code === 'NO_DIRECTORY') {
      throw new Error(
        en
          ? `Could not open "${panel.name}" directly here. Open it from the side rail icon.`
          : `当前上下文无法直接跳转到「${panel.name}」，请点击侧栏同名图标打开。`,
      );
    }
    if (code === 'UNSUPPORTED') {
      throw new Error(
        en
          ? `This view cannot open "${panel.name}" directly. Open it from the side rail.`
          : `当前视图不支持直接打开「${panel.name}」，请从侧栏打开。`,
      );
    }
    throw new Error(
      en
        ? `Could not open "${panel.name}". Reload the interface and try again.`
        : `未能打开「${panel.name}」。请重新加载界面后重试。`,
    );
  }
}
