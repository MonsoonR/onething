import { AbilityConstant, Configuration, ConfigurationConstant, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';

export default class EntryAbility extends UIAbility {
  private mainWindow?: window.Window;

  onCreate(_want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    try {
      this.context.getApplicationContext().setColorMode(ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET);
    } catch {
      console.warn('Could not follow the system color mode');
    }
  }

  onWindowStageCreate(stage: window.WindowStage): void {
    try {
      this.mainWindow = stage.getMainWindowSync();
      this.keepAwake(true);
      // The artwork reaches behind the status icons. The page keeps its controls
      // clear of them with env(safe-area-inset-*).
      this.mainWindow.setWindowLayoutFullScreen(true).catch(() => console.warn('Full window unavailable'));
      this.updateIcons(this.context.config.colorMode);
    } catch {
      console.warn('Could not initialize the window');
    }
    try {
      stage.loadContent('pages/Index').catch(() => console.error('Could not load OneThing'));
    } catch {
      console.error('Could not open application window');
    }
  }

  onConfigurationUpdate(config: Configuration): void { this.updateIcons(config.colorMode); }
  onForeground(): void { this.keepAwake(true); }
  onBackground(): void {
    this.keepAwake(false);
    // Cookies are otherwise written now and then, so a sign-in could be lost with the process.
    try {
      webview.WebCookieManager.saveCookieAsync().catch(() => console.warn('Could not save cookies'));
    } catch {
      console.warn('Could not save cookies');
    }
  }
  onWindowStageDestroy(): void { this.mainWindow = undefined; }

  private updateIcons(mode?: ConfigurationConstant.ColorMode): void {
    const color = mode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK ? '#F4E9E4' : '#33282C';
    this.mainWindow?.setWindowSystemBarProperties({
      statusBarColor: '#00000000', statusBarContentColor: color,
      navigationBarColor: '#00000000', navigationBarContentColor: color
    }).catch(() => console.warn('System bar colors unavailable'));
  }

  private keepAwake(value: boolean): void {
    this.mainWindow?.setWindowKeepScreenOn(value).catch(() => {
      console.warn('Screen wake unavailable');
    });
  }
}
