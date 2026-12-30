!include "LogicLib.nsh"
!include "WinMessages.nsh"

!ifndef BUILD_UNINSTALLER

Var /GLOBAL SaveItHeroBmp
Var /GLOBAL SaveItScaledBmp
Var /GLOBAL SaveItBgCtrl

!macro customHeader
  ManifestDPIAware true
  Caption "Save It Installer"
!macroend

!macro customInit
  InitPluginsDir
  File "/oname=$PLUGINSDIR\installerHero.bmp" "${BUILD_RESOURCES_DIR}\installerHero.bmp"
!macroend

!macro customInstallMode
  # Automatically install without wizard prompts (preserving machine-wide mode if upgrading one)
  ${If} $hasPerMachineInstallation == "1"
    StrCpy $isForceMachineInstall "1"
  ${Else}
    StrCpy $isForceCurrentInstall "1"
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW SaveItModernInstShow
!macroend

!macro customFinishPage
  # Single-window streamlined installer: no separate Finish wizard page
!macroend

!macro customInstall
  ${IfNot} ${Silent}
    # Ensure progress bar visually reaches 100% smoothly before launching Save It
    FindWindow $R0 "#32770" "" $HWNDPARENT
    GetDlgItem $R1 $R0 1004
    SendMessage $R1 0x0402 100 0
    Sleep 350
    HideWindow
    ${If} $SaveItHeroBmp != 0
      System::Call "gdi32::DeleteObject(p $SaveItHeroBmp)"
      StrCpy $SaveItHeroBmp 0
    ${EndIf}
    ${If} $SaveItScaledBmp != 0
      System::Call "gdi32::DeleteObject(p $SaveItScaledBmp)"
      StrCpy $SaveItScaledBmp 0
    ${EndIf}
    ${If} ${isUpdated}
      StrCpy $1 "--updated"
    ${Else}
      StrCpy $1 ""
    ${EndIf}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    !insertmacro quitSuccess
  ${EndIf}
!macroend

Function SaveItModernInstShow
  ${If} ${Silent}
    Return
  ${EndIf}

  # 1. Set exact clean titlebar caption ("Save It Installer")
  System::Call 'user32::SetWindowTextW(p $HWNDPARENT, w "Save It Installer")'

  # 2. Detect monitor DPI so layout scales sharply across 100% / 125% / 150% / 200% displays
  System::Call "user32::GetDC(p 0) p.r1"
  System::Call "gdi32::GetDeviceCaps(p r1, i 88) i.r2"
  System::Call "user32::ReleaseDC(p 0, p r1)"
  ${If} $2 <= 0
    StrCpy $2 96
  ${EndIf}

  # Logical client dimensions at 96 DPI: 680 x 400
  IntOp $R3 680 * $2
  IntOp $R3 $R3 / 96
  IntOp $R4 400 * $2
  IntOp $R4 $R4 / 96

  # 3. Find the active inner InstFiles child dialog ($R0)
  FindWindow $R0 "#32770" "" $HWNDPARENT

  # 4. Hide all legacy NSIS outer header/footer/button controls on $HWNDPARENT
  System::Call "user32::GetWindow(p $HWNDPARENT, i 5) p.r1"
  ${DoWhile} $1 != 0
    ${If} $1 != $R0
      ShowWindow $1 ${SW_HIDE}
    ${EndIf}
    System::Call "user32::GetWindow(p r1, i 2) p.r1"
  ${Loop}

  # 5. Resize $HWNDPARENT so its inner client area is pixel-exact ($R3 x $R4), centered on screen
  System::Call "user32::GetWindowLongW(p $HWNDPARENT, i -16) i.r6"
  System::Call "user32::GetWindowLongW(p $HWNDPARENT, i -20) i.r7"

  System::Call "*(i 0, i 0, i $R3, i $R4) p.r5"
  System::Call "user32::AdjustWindowRectEx(p r5, i r6, i 0, i r7)"
  System::Call "*$5(i .r8, i .r9, i .r1, i .r2)"
  IntOp $R5 $1 - $8
  IntOp $R6 $2 - $9

  System::Call "user32::SystemParametersInfoW(i 0x0030, i 0, p r5, i 0)"
  System::Call "*$5(i .r8, i .r9, i .r1, i .r2)"
  System::Free $5

  IntOp $1 $1 - $8
  IntOp $1 $1 - $R5
  IntOp $1 $1 / 2
  IntOp $8 $8 + $1

  IntOp $2 $2 - $9
  IntOp $2 $2 - $R6
  IntOp $2 $2 / 2
  IntOp $9 $9 + $2

  System::Call "user32::SetWindowPos(p $HWNDPARENT, p 0, i r8, i r9, i $R5, i $R6, i 0x0034)"
  System::Call "user32::SetWindowPos(p $R0, p 0, i 0, i 0, i $R3, i $R4, i 0x0014)"

  # 6. Keep only the real progress bar (ID 1004) inside $R0; hide status label & details button
  GetDlgItem $R1 $R0 1004
  System::Call "user32::GetWindow(p $R0, i 5) p.r1"
  ${DoWhile} $1 != 0
    ${If} $1 != $R1
      ShowWindow $1 ${SW_HIDE}
    ${EndIf}
    System::Call "user32::GetWindow(p r1, i 2) p.r1"
  ${Loop}

  # 7. Load 2x Retina 1360x800 installerHero.bmp and HALFTONE-scale to ($R3 x $R4)
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\installerHero.bmp", i 0, i 0, i 0, i 0x2010) p.s'
  Pop $SaveItHeroBmp

  ${If} $SaveItHeroBmp != 0
    System::Call "user32::GetDC(p $HWNDPARENT) p.r1"
    System::Call "gdi32::CreateCompatibleDC(p r1) p.r2"
    System::Call "gdi32::CreateCompatibleDC(p r1) p.r3"
    System::Call "gdi32::CreateCompatibleBitmap(p r1, i $R3, i $R4) p.r4"
    StrCpy $SaveItScaledBmp $4

    System::Call "gdi32::SelectObject(p r2, p $SaveItHeroBmp) p.r5"
    System::Call "gdi32::SelectObject(p r3, p $SaveItScaledBmp) p.r6"
    System::Call "gdi32::SetStretchBltMode(p r3, i 4)"
    System::Call "gdi32::SetBrushOrgEx(p r3, i 0, i 0, p 0)"
    System::Call "gdi32::StretchBlt(p r3, i 0, i 0, i $R3, i $R4, p r2, i 0, i 0, i 1360, i 800, i 0x00CC0020)"

    System::Call "gdi32::SelectObject(p r2, p r5)"
    System::Call "gdi32::SelectObject(p r3, p r6)"
    System::Call "gdi32::DeleteDC(p r2)"
    System::Call "gdi32::DeleteDC(p r3)"
    System::Call "user32::ReleaseDC(p $HWNDPARENT, p r1)"

    System::Call "kernel32::GetModuleHandleW(p 0) p.r7"
    # WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | SS_BITMAP = 0x5400000E
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i $R3, i $R4, p $R0, p 0, p r7, p 0) p.s'
    Pop $SaveItBgCtrl

    SendMessage $SaveItBgCtrl 0x0172 0 $SaveItScaledBmp
    System::Call "user32::SetWindowPos(p $SaveItBgCtrl, p 1, i 0, i 0, i $R3, i $R4, i 0x0010)"
  ${EndIf}

  # 8. Style progress bar ($R1): flat borderless white track (#FFFFFF) + solid azure fill (#0090ED)
  System::Call 'uxtheme::SetWindowTheme(p $R1, w "", w "")'

  System::Call "user32::GetWindowLongW(p $R1, i -16) i.r1"
  IntOp $2 0x00800000 ~
  IntOp $1 $1 & $2
  IntOp $1 $1 | 0x04000001
  System::Call "user32::SetWindowLongW(p $R1, i -16, i r1)"

  System::Call "user32::GetWindowLongW(p $R1, i -20) i.r1"
  IntOp $2 0x00020200 ~
  IntOp $1 $1 & $2
  System::Call "user32::SetWindowLongW(p $R1, i -20, i r1)"

  SendMessage $R1 0x2001 0 0x00FFFFFF
  SendMessage $R1 0x0409 0 0x00ED9000

  # Position progress bar symmetrically on right panel (0.588 * W, 0.456 * H, 0.340 * W, 0.046 * H)
  IntOp $1 $R3 * 588
  IntOp $1 $1 / 1000
  IntOp $2 $R4 * 456
  IntOp $2 $2 / 1000
  IntOp $3 $R3 * 340
  IntOp $3 $3 / 1000
  IntOp $4 $R4 * 46
  IntOp $4 $4 / 1000

  System::Call "user32::SetWindowPos(p $R1, p 0, i r1, i r2, i r3, i r4, i 0x0060)"
  System::Call "user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x0585)"
FunctionEnd

!endif
