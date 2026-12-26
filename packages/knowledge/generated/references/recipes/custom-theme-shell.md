# Build a theme-aware shell around Dyrected UI

The page, layout shell, and Dyrected-powered UI all need to agree on the same light and dark mode.

Use the public theme provider and hook near the app root so custom shells, dashboards, and Dyrected UI share one resolved theme state.

```ts
import {
  AdminThemeProvider,
  AdminThemedRoot,
  useAdminTheme,
} from "@dyrected/react";

function ThemeSwitcher() {
  const { theme, setTheme } = useAdminTheme();

  return (
    <select
      value={theme}
      onChange={(event) => setTheme(event.target.value as "system" | "light" | "dark")}
    >
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  );
}

export default function DashboardRoute() {
  return (
    <AdminThemeProvider>
      <AdminThemedRoot>
        <header>
          <ThemeSwitcher />
        </header>

        <main>{/* page content */}</main>
      </AdminThemedRoot>
    </AdminThemeProvider>
  );
}
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/custom-theme-shell
