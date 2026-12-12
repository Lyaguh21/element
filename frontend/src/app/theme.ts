import {
  Autocomplete,
  Button,
  createTheme,
  DEFAULT_THEME,
  Input,
  MultiSelect,
  NumberInput,
  PasswordInput,
  SegmentedControl,
  Select,
  Textarea,
  TextInput,
} from "@mantine/core";
import { DateInput, DatePickerInput, MonthPickerInput } from "@mantine/dates";
import type { CSSVariablesResolver } from "@mantine/core";

const palette = {
  background: "#dfe4db",
  surface: "#f7f9f5",
  secondary: "#e8ede5",
  border: "#d7ded3",
  muted: "#626d60",
  ink: "#151813",
};

export const theme = createTheme({
  fontFamily: "Rubik, sans-serif",
  headings: {
    fontFamily: "Rubik, sans-serif",
    fontWeight: "500",
    sizes: {
      h1: { fontSize: "36px", lineHeight: "44px" },
      h2: { fontSize: "22px", lineHeight: "28px" },
    },
  },
  fontSizes: { ...DEFAULT_THEME.fontSizes, xs: "12px", sm: "14px" },
  colors: {
    ink: [
      "#f7f9f5",
      "#e8ede5",
      "#dfe4db",
      "#d7ded3",
      "#a8b2a5",
      "#7b8778",
      "#626d60",
      "#414a3e",
      "#2a3027",
      "#151813",
    ],
    lime: [
      "#fcffe9",
      "#f7ffd0",
      "#f2ffad",
      "#eeff87",
      "#eaff67",
      "#ddf452",
      "#c4dc39",
      "#a3b926",
      "#83971b",
      "#647510",
    ],
  },
  black: palette.ink,
  primaryColor: "ink",
  primaryShade: 9,
  defaultRadius: "md",
  radius: { md: "16px", xl: "24px" },
  components: {
    Input: Input.extend({ classNames: { input: "element-field" } }),
    TextInput: TextInput.extend({
      defaultProps: { size: "md", placeholder: "Введите значение" },
    }),
    Textarea: Textarea.extend({
      defaultProps: { size: "md", placeholder: "Введите текст" },
    }),
    NumberInput: NumberInput.extend({
      defaultProps: { size: "md", placeholder: "Введите число" },
    }),
    PasswordInput: PasswordInput.extend({
      defaultProps: { size: "md", placeholder: "Введите пароль" },
    }),
    Select: Select.extend({
      defaultProps: { size: "md", placeholder: "Выберите вариант" },
    }),
    MultiSelect: MultiSelect.extend({
      defaultProps: { size: "md", placeholder: "Выберите из списка" },
    }),
    Autocomplete: Autocomplete.extend({
      defaultProps: { size: "md", placeholder: "Начните вводить текст" },
    }),
    DateInput: DateInput.extend({
      defaultProps: { size: "md", placeholder: "Выберите дату" },
    }),
    DatePickerInput: DatePickerInput.extend({
      defaultProps: { size: "md", placeholder: "Выберите дату" },
    }),
    MonthPickerInput: MonthPickerInput.extend({
      defaultProps: { size: "md", placeholder: "Выберите месяц" },
    }),
    Button: Button.extend({
      defaultProps: { h: 44, px: 16, fw: 500, radius: "md" },
    }),
    SegmentedControl: SegmentedControl.extend({
      defaultProps: { withItemsBorders: false },
    }),
  },
});

export const cssVariablesResolver: CSSVariablesResolver = (theme) => ({
  variables: {
    "--element-background": palette.background,
    "--element-surface": palette.surface,
    "--element-secondary": palette.secondary,
    "--element-border": palette.border,
    "--element-muted": palette.muted,
    "--element-ink": palette.ink,
    "--element-auth-card": "#f9faf6",
    "--element-auth-border": "#879482",
    "--element-accent": theme.colors.lime[4],
  },
  light: {
    "--mantine-color-body": palette.background,
    "--mantine-color-text": palette.ink,
    "--mantine-color-dimmed": palette.muted,
    "--mantine-color-default-border": palette.border,
  },
  dark: {},
});
