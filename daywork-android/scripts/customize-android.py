#!/usr/bin/env python3
"""Applies Daywork.uz settings to the generated Capacitor android/ project:
location permissions, version, release signing (keystore.properties), launcher icons and splash.
Run from daywork-android/ after `npx cap add android` / `npx cap sync android`. Safe to run repeatedly."""
import glob, math, os, re, sys
from PIL import Image, ImageDraw, ImageFont

VERSION_CODE = int(os.environ.get("VERSION_CODE", "2"))
VERSION_NAME = os.environ.get("VERSION_NAME", "1.1.0")
A = "android"; RES = f"{A}/app/src/main/res"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
BRAND = (18, 72, 48)  # oklch(0.36 0.07 160) from src/styles.css
HEX = "#%02X%02X%02X" % BRAND

def glyph(size, scale, bg=None, rounded=0):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if bg:
        if rounded: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * rounded), fill=bg + (255,))
        else: d.rectangle([0, 0, S, S], fill=bg + (255,))
    f = ImageFont.truetype(FONT, int(S * scale)); b = d.textbbox((0, 0), "D", font=f)
    w, h = b[2] - b[0], b[3] - b[1]
    d.text(((S - w) / 2 - b[0], (S - h) / 2 - b[1]), "D", font=f, fill=(255, 255, 255, 255))
    return im.resize((size, size), Image.LANCZOS)

for dn, px in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    d = f"{RES}/mipmap-{dn}"
    glyph(px, 0.62, BRAND, 0.22).save(f"{d}/ic_launcher.png")
    sq = glyph(px, 0.62, BRAND)
    mask = Image.new("L", (px * 4, px * 4), 0); ImageDraw.Draw(mask).ellipse([0, 0, px * 4 - 1, px * 4 - 1], fill=255)
    rd = Image.new("RGBA", (px, px), (0, 0, 0, 0)); rd.paste(sq, (0, 0), mask.resize((px, px), Image.LANCZOS)); rd.save(f"{d}/ic_launcher_round.png")
    glyph(px * 108 // 48, 0.40).save(f"{d}/ic_launcher_foreground.png")
open(f"{RES}/values/ic_launcher_background.xml", "w").write(
    f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{HEX}</color>\n</resources>\n')
for p in glob.glob(f"{RES}/drawable*/splash.png"):
    w, h = Image.open(p).size
    im = Image.new("RGB", (w, h), BRAND); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(min(w, h) * 0.16)); t = "Daywork.uz"; b = d.textbbox((0, 0), t, font=f)
    d.text(((w - (b[2] - b[0])) / 2 - b[0], (h - (b[3] - b[1])) / 2 - b[1]), t, font=f, fill=(255, 255, 255)); im.save(p)

mp = f"{A}/app/src/main/AndroidManifest.xml"; s = open(mp).read()
if "ACCESS_FINE_LOCATION" not in s:
    s = s.replace('<uses-permission android:name="android.permission.INTERNET" />', '''<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />''')
# keep user data on the phone only; do not let Android auto-backup copy local accounts to the cloud
s = s.replace('android:allowBackup="true"', 'android:allowBackup="false"')
open(mp, "w").write(s)

bp = f"{A}/app/build.gradle"; s = open(bp).read()
s = re.sub(r"versionCode \d+", f"versionCode {VERSION_CODE}", s)
s = re.sub(r'versionName "[^"]*"', f'versionName "{VERSION_NAME}"', s)
if "keystoreProps" not in s:
    s = s.replace("apply plugin: 'com.android.application'\n", """apply plugin: 'com.android.application'

def keystoreProps = new Properties()
def keystoreFile = rootProject.file('keystore.properties')
if (keystoreFile.exists()) keystoreProps.load(new FileInputStream(keystoreFile))
""", 1)
    s = s.replace("    buildTypes {\n        release {", """    signingConfigs {
        release {
            if (keystoreFile.exists()) {
                storeFile file(keystoreProps['storeFile'])
                storePassword keystoreProps['storePassword']
                keyAlias keystoreProps['keyAlias']
                keyPassword keystoreProps['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            if (keystoreFile.exists()) signingConfig signingConfigs.release""", 1)
open(bp, "w").write(s)
print("customized: version", VERSION_NAME, VERSION_CODE)
