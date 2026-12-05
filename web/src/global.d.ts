export {};

declare global {
  interface Window {
    /** Défini par web/public/theme.js : applique le thème choisi. */
    memoTheme?: (theme: string) => void;
  }
}
