import { webview } from '@kit.ArkWeb';
import { util } from '@kit.ArkTS';
import { common } from '@kit.AbilityKit';

function mime(path: string): string {
  if (path.endsWith('.html')) return 'text/html';
  if (path.endsWith('.js')) return 'text/javascript';
  if (path.endsWith('.css')) return 'text/css';
  if (path.endsWith('.woff2')) return 'font/woff2';
  if (path.endsWith('.mp3')) return 'audio/mpeg';
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  private origin: string = '';
  private visible: boolean = true;
  private exited: boolean = false;
  private lastReload: number = 0;

  aboutToAppear(): void {
    try {
      const bytes = this.getUIContext().getHostContext()!.resourceManager.getRawFileContentSync('origin.txt');
      this.origin = util.TextDecoder.create('utf-8').decodeToString(bytes);
    } catch {
      console.error('Could not read site configuration');
    }
  }

  onPageShow(): void {
    this.visible = true;
    if (this.exited) this.reopen();
  }

  onPageHide(): void { this.visible = false; }

  private reopen(): void {
    this.exited = false;
    this.lastReload = Date.now();
    try {
      this.controller.loadUrl(this.origin + '/');
    } catch {
      console.error('Could not reopen OneThing');
    }
  }

  onBackPress(): boolean {
    // The page closes what is open or returns to the timer. Otherwise the app steps aside, still running.
    try {
      this.controller.runJavaScript('Boolean(window.oneThingBack && window.oneThingBack())')
        .then((handled: string) => { if (handled !== 'true') this.stepAside(); })
        .catch(() => this.stepAside());
    } catch {
      this.stepAside();
    }
    return true;
  }

  private stepAside(): void {
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    context.moveAbilityToBackground().catch(() => console.warn('Could not leave the foreground'));
  }

  private openOutside(address: string): void {
    if (!address.startsWith('https://')) return;
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    context.openLink(address).catch(() => console.warn('Could not open the link'));
  }

  private resource(address: string): WebResourceResponse | null {
    const response = new WebResourceResponse();
    if (address.startsWith(this.origin + '/')) {
      const relative = address.slice(this.origin.length + 1).split(/[?#]/)[0];
      if (relative === 'api' || relative.startsWith('api/')) return null;
      const path = relative || 'index.html';
      if (!path.includes('..') && /^[a-zA-Z0-9._/-]+$/.test(path)) {
        try {
          const bytes = this.getUIContext().getHostContext()!.resourceManager.getRawFileContentSync('web/' + path);
          response.setResponseData(bytes.buffer as ArrayBuffer);
          response.setResponseMimeType(mime(path));
          response.setResponseEncoding('UTF-8');
          response.setResponseHeader([{ headerKey: 'Cache-Control', headerValue: 'no-store' }]);
          response.setResponseCode(200);
          response.setReasonMessage('OK');
          return response;
        } catch {
          // A missing bundled file must not load a different version from the site.
        }
      }
    }
    response.setResponseData('');
    response.setResponseCode(404);
    response.setReasonMessage('Not Found');
    return response;
  }

  build() {
    Column() {
      if (!this.origin) {
        Text('无法读取应用配置，请重新安装一事。')
      } else {
        Web({ src: this.origin + '/', controller: this.controller })
        .width('100%')
        .height('100%')
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .mediaPlayGestureAccess(false)
        // Without this the page never learns that the system is in dark mode.
        .darkMode(WebDarkMode.Auto)
        .keyboardAvoidMode(WebKeyboardAvoidMode.RESIZE_CONTENT)
        .onLoadIntercept((event) => {
          if (!event) return true;
          const address = event.data.getRequestUrl();
          if (address.startsWith(this.origin + '/')) return false;
          if (event.data.isRequestGesture()) this.openOutside(address);
          return true;
        })
        // The system may take the page's process away. Everything that counts is in the local database.
        .onRenderExited(() => {
          this.exited = true;
          // A page that keeps failing waits until the app is opened again.
          if (this.visible && Date.now() - this.lastReload > 10_000) this.reopen();
        })
        .onInterceptRequest((event) => {
          if (!event) return null;
          return this.resource(event.request.getRequestUrl());
        })
      }
    }.width('100%').height('100%')
  }
}
