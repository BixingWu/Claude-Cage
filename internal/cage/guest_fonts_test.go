package cage

import (
	"encoding/xml"
	"io"
	"strings"
	"testing"
)

func TestGuestSetupInstallsHiDPIFonts(t *testing.T) {
	for _, pkg := range []string{"fonts-inter", "fonts-jetbrains-mono", "fonts-noto-cjk", "--no-install-recommends"} {
		if !strings.Contains(guestDependencies, pkg) {
			t.Errorf("guest-setup.sh missing %q", pkg)
		}
	}
}

func TestGuestStartConfiguresGrayscaleHiDPIFontconfig(t *testing.T) {
	const startMarker = "sudo tee /etc/fonts/conf.d/72-cage-hidpi-fonts.conf >/dev/null <<'FONTCONFIG_HIDPI'\n"
	const endMarker = "\nFONTCONFIG_HIDPI"
	start := strings.Index(guestStart, startMarker)
	if start < 0 {
		t.Fatal("72-cage-hidpi-fonts.conf heredoc missing from guest-start.sh")
	}
	body := guestStart[start+len(startMarker):]
	end := strings.Index(body, endMarker)
	if end < 0 {
		t.Fatal("72-cage-hidpi-fonts.conf heredoc is not terminated")
	}
	xmlText := body[:end]

	decoder := xml.NewDecoder(strings.NewReader(xmlText))
	for {
		_, err := decoder.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatalf("72-cage-hidpi-fonts.conf is not valid XML: %v", err)
		}
	}
	for _, want := range []string{
		`<const>hintslight</const>`,
		`<const>none</const>`,
		`<const>lcdnone</const>`,
		`<family>Inter</family>`,
		`<family>JetBrains Mono</family>`,
	} {
		if !strings.Contains(xmlText, want) {
			t.Errorf("72-cage-hidpi-fonts.conf missing %s", want)
		}
	}
}
