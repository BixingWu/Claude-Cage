package workbench

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/pelletier/go-toml/v2"
)

type AppearanceFonts struct {
	UI   string `json:"ui" toml:"ui"`
	Code string `json:"code" toml:"code"`
}
type AppearanceTheme struct {
	Preset        string            `json:"preset"`
	Accent        string            `json:"accent" toml:"accent"`
	Surface       string            `json:"surface" toml:"surface"`
	Ink           string            `json:"ink" toml:"ink"`
	Contrast      int               `json:"contrast" toml:"contrast"`
	OpaqueWindows bool              `json:"opaqueWindows" toml:"opaqueWindows"`
	Fonts         AppearanceFonts   `json:"fonts" toml:"fonts"`
	Colors        map[string]string `json:"colors,omitempty"`
	Terminal      map[string]string `json:"terminal,omitempty"`
}
type SavedAppearanceTheme struct {
	ID    string          `json:"id"`
	Name  string          `json:"name"`
	Light AppearanceTheme `json:"lightTheme"`
	Dark  AppearanceTheme `json:"darkTheme"`
}
type Appearance struct {
	CustomThemes      []SavedAppearanceTheme `json:"customThemes,omitempty"`
	Mode              string                 `json:"mode"`
	Light             AppearanceTheme        `json:"lightTheme"`
	Dark              AppearanceTheme        `json:"darkTheme"`
	UIFontSize        int                    `json:"uiFontSize"`
	CodeFontSize      int                    `json:"codeFontSize"`
	PointerCursors    bool                   `json:"pointerCursors"`
	FontSmoothing     bool                   `json:"fontSmoothing"`
	ReducedMotion     string                 `json:"reducedMotion"`
	SyncGuestTheme    bool                   `json:"syncGuestTheme"`
	BlurStatusNetwork bool                   `json:"blurStatusNetwork"`
}

func defaultAppearance() Appearance {
	return Appearance{
		Mode: "system",
		Light: AppearanceTheme{
			Preset:   "claude",
			Accent:   "#c6613f",
			Surface:  "#faf9f5",
			Ink:      "#2e2e2b",
			Contrast: 45,
			Colors: map[string]string{
				"chrome":    "#f4f3ee",
				"sidebar":   "#f4f3ee",
				"toolbar":   "#f4f3ee",
				"input":     "#ffffff",
				"line":      "#e4e3dd",
				"strong":    "#141413",
				"muted":     "#72716b",
				"hover":     "#eae9e3",
				"selected":  "#e2e1da",
				"selection": "#f5d9cd",
				"button":    "#c6613f",
				"buttonInk": "#ffffff",
				"accentInk": "#ffffff",
				"link":      "#b35435",
				"success":   "#2c7a52",
				"warning":   "#9f6b17",
				"danger":    "#b83b3b",
			},
			Terminal: map[string]string{
				"black":         "#2e2e2b",
				"red":           "#b83b3b",
				"green":         "#2c7a52",
				"yellow":        "#9f6b17",
				"blue":          "#3564a8",
				"magenta":       "#884a92",
				"cyan":          "#287373",
				"white":         "#5c5b56",
				"brightBlack":   "#72716b",
				"brightRed":     "#a12d2d",
				"brightGreen":   "#216643",
				"brightYellow":  "#87580d",
				"brightBlue":    "#29528f",
				"brightMagenta": "#73397d",
				"brightCyan":    "#1e5e5e",
				"brightWhite":   "#141413",
			},
		},
		Dark: AppearanceTheme{
			Preset:   "claude",
			Accent:   "#d97757",
			Surface:  "#1f1f1d",
			Ink:      "#e8e6df",
			Contrast: 60,
			Colors: map[string]string{
				"chrome":    "#1a1a18",
				"sidebar":   "#1a1a18",
				"toolbar":   "#1a1a18",
				"input":     "#262624",
				"line":      "#2e2e2b",
				"strong":    "#faf9f5",
				"muted":     "#9b9990",
				"hover":     "#262623",
				"selected":  "#2f2f2b",
				"selection": "#4d352b",
				"button":    "#c6613f",
				"buttonInk": "#faf9f5",
				"accentInk": "#faf9f5",
				"link":      "#e58e70",
				"success":   "#4ead7b",
				"warning":   "#d4a14a",
				"danger":    "#d96666",
			},
			Terminal: map[string]string{
				"black":         "#333330",
				"red":           "#e07a7a",
				"green":         "#6ec494",
				"yellow":        "#e0b869",
				"blue":          "#7ca8e0",
				"magenta":       "#c292d6",
				"cyan":          "#6ec0bd",
				"white":         "#e8e6df",
				"brightBlack":   "#8a8880",
				"brightRed":     "#eb8c8c",
				"brightGreen":   "#82d4a6",
				"brightYellow":  "#ebd688",
				"brightBlue":    "#94baeb",
				"brightMagenta": "#d2a8e3",
				"brightCyan":    "#86d1ce",
				"brightWhite":   "#faf9f5",
			},
		},
		UIFontSize:     14,
		CodeFontSize:   13,
		FontSmoothing:  true,
		ReducedMotion:  "system",
		SyncGuestTheme: true,
	}
}

func (a Appearance) validate() error {
	if a.Mode != "system" && a.Mode != "light" && a.Mode != "dark" {
		return errors.New("请选择跟随系统、浅色或深色外观")
	}
	if a.UIFontSize < 12 || a.UIFontSize > 24 || a.CodeFontSize < 10 || a.CodeFontSize > 24 {
		return errors.New("界面字号范围为 12–24，代码字号范围为 10–24")
	}
	if a.ReducedMotion != "system" && a.ReducedMotion != "on" && a.ReducedMotion != "off" {
		return errors.New("减少动态效果选项无效")
	}
	if err := validateAppearanceTheme(a.Light); err != nil {
		return err
	}
	if err := validateAppearanceTheme(a.Dark); err != nil {
		return err
	}
	if len(a.CustomThemes) > 50 {
		return errors.New("最多保存 50 个自定义主题，请先删除不需要的主题")
	}
	ids := make(map[string]bool)
	for _, saved := range a.CustomThemes {
		if !regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`).MatchString(saved.ID) || ids[saved.ID] {
			return errors.New("自定义主题标识无效或重复")
		}
		ids[saved.ID] = true
		if strings.TrimSpace(saved.Name) == "" || utf8.RuneCountInString(saved.Name) > 80 {
			return errors.New("请输入 1–80 个字符的主题名称")
		}
		if err := validateAppearanceTheme(saved.Light); err != nil {
			return err
		}
		if err := validateAppearanceTheme(saved.Dark); err != nil {
			return err
		}
	}
	return nil
}

var appearanceColorKeys = strings.Fields("sidebar sidebarInk toolbar toolbarInk chrome chromeDark strong muted line input button buttonInk accentInk link focus hover selected selection success warning danger inactive")
var terminalColorKeys = strings.Fields("background foreground cursor cursorAccent selectionBackground black red green yellow blue magenta cyan white brightBlack brightRed brightGreen brightYellow brightBlue brightMagenta brightCyan brightWhite")
var appearanceColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func validateAppearanceTheme(theme AppearanceTheme) error {
	if !appearanceColor.MatchString(theme.Accent) || !appearanceColor.MatchString(theme.Surface) || !appearanceColor.MatchString(theme.Ink) {
		return errors.New("颜色须为六位十六进制值，例如 #fdf6e3")
	}
	if theme.Contrast < 0 || theme.Contrast > 100 {
		return errors.New("对比度范围为 0–100")
	}
	if utf8.RuneCountInString(theme.Preset) > 80 {
		return errors.New("主题名称过长")
	}
	for _, font := range []string{theme.Fonts.UI, theme.Fonts.Code} {
		if utf8.RuneCountInString(font) > 200 || strings.ContainsAny(font, ";{}<>\r\n") {
			return errors.New("字体名称无效")
		}
	}
	for field, colors := range map[string]map[string]string{"colors": theme.Colors, "terminal": theme.Terminal} {
		allowed := appearanceColorKeys
		if field == "terminal" {
			allowed = terminalColorKeys
		}
		for key, value := range colors {
			found := false
			for _, candidate := range allowed {
				if key == candidate {
					found = true
					break
				}
			}
			if !found || !appearanceColor.MatchString(value) {
				return errors.New("元素颜色无效或包含不支持的颜色项目")
			}
		}
	}
	return nil
}

func (s *Server) getAppearance(w http.ResponseWriter, r *http.Request) {
	a, _, err := loadSavedAppearance(s.profile)
	if err != nil {
		requestError(w, err)
		return
	}
	jsonReply(w, a)
}

func (s *Server) saveAppearance(w http.ResponseWriter, r *http.Request) {
	a := Appearance{SyncGuestTheme: true}
	if !readJSON(w, r, &a, 512<<10) {
		return
	}
	if err := a.validate(); err != nil {
		requestError(w, err)
		return
	}
	if err := writePrivate(filepath.Join(s.profile, "appearance.json"), a); err != nil {
		requestError(w, errors.New("外观设置未能保存，请重试"))
		return
	}
	s.onAppearanceSaved(a)
	jsonReply(w, a)
}

func readCodexAppearance(configPath string) (Appearance, error) {
	a := defaultAppearance()
	a.Light = AppearanceTheme{
		Preset:   "codex",
		Accent:   "#339cff",
		Surface:  "#ffffff",
		Ink:      "#1a1c1f",
		Contrast: 45,
	}
	a.Dark = AppearanceTheme{
		Preset:   "codex",
		Accent:   "#339cff",
		Surface:  "#181818",
		Ink:      "#ffffff",
		Contrast: 60,
	}
	a.CodeFontSize = 12
	var config struct {
		Desktop struct {
			Mode           string           `toml:"appearanceTheme"`
			Light          *AppearanceTheme `toml:"appearanceLightChromeTheme"`
			Dark           *AppearanceTheme `toml:"appearanceDarkChromeTheme"`
			LightPreset    string           `toml:"appearanceLightCodeThemeId"`
			DarkPreset     string           `toml:"appearanceDarkCodeThemeId"`
			UIFontSize     int              `toml:"sansFontSize"`
			CodeFontSize   int              `toml:"codeFontSize"`
			PointerCursors bool             `toml:"usePointerCursors"`
			FontSmoothing  *bool            `toml:"useFontSmoothing"`
		} `toml:"desktop"`
	}
	b, err := os.ReadFile(configPath)
	if err != nil {
		return a, errors.New("未找到本机 Codex 配置")
	}
	if err = toml.Unmarshal(b, &config); err != nil {
		return a, errors.New("无法解析本机 Codex 配置")
	}
	d := config.Desktop
	if d.Mode != "" {
		a.Mode = d.Mode
	}
	if d.Light != nil {
		a.Light = *d.Light
	}
	if d.Dark != nil {
		a.Dark = *d.Dark
	}
	a.Light.Preset = d.LightPreset
	if a.Light.Preset == "" {
		a.Light.Preset = "codex"
	}
	a.Dark.Preset = d.DarkPreset
	if a.Dark.Preset == "" {
		a.Dark.Preset = "codex"
	}
	if d.UIFontSize != 0 {
		a.UIFontSize = d.UIFontSize
	}
	if d.CodeFontSize != 0 {
		a.CodeFontSize = d.CodeFontSize
	}
	a.PointerCursors = d.PointerCursors
	if d.FontSmoothing != nil {
		a.FontSmoothing = *d.FontSmoothing
	}
	// This preference is stored separately by Codex; no other state is returned.
	var global struct {
		ReducedMotion string `json:"reduced-motion-preference"`
	}
	if b, err := os.ReadFile(filepath.Join(filepath.Dir(configPath), ".codex-global-state.json")); err == nil && json.Unmarshal(b, &global) == nil && global.ReducedMotion != "" {
		a.ReducedMotion = global.ReducedMotion
	}
	return a, a.validate()
}

func (s *Server) codexAppearance(w http.ResponseWriter, r *http.Request) {
	home, err := os.UserHomeDir()
	if err != nil {
		requestError(w, errors.New("无法定位本机用户目录"))
		return
	}
	a, err := readCodexAppearance(filepath.Join(home, ".codex", "config.toml"))
	if err != nil {
		requestError(w, err)
		return
	}
	jsonReply(w, a)
}
