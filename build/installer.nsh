!include "LogicLib.nsh"
!include "WinMessages.nsh"
!include "nsDialogs.nsh"

!ifndef BUILD_UNINSTALLER

Var /GLOBAL SaveItDpi
Var /GLOBAL SaveItClientW
Var /GLOBAL SaveItClientH
Var /GLOBAL SaveItWindowConfigured

Var /GLOBAL SaveItSetupRawBmp
Var /GLOBAL SaveItSetupScaledBmp
Var /GLOBAL SaveItSetupBgCtrl

Var /GLOBAL SaveItHeroBmp
Var /GLOBAL SaveItScaledBmp
Var /GLOBAL SaveItBgCtrl

Var /GLOBAL SaveItStdOnBmp
Var /GLOBAL SaveItStdOffBmp
Var /GLOBAL SaveItProOnBmp
Var /GLOBAL SaveItProOffBmp
Var /GLOBAL SaveItUltraOnBmp
Var /GLOBAL SaveItUltraOffBmp
Var /GLOBAL SaveItStartBtnBmp

Var /GLOBAL SaveItSetupDialog
Var /GLOBAL SaveItNameInput
Var /GLOBAL SaveItNameFont
Var /GLOBAL SaveItHandCursor

Var /GLOBAL SaveItStdCardCtrl
Var /GLOBAL SaveItProCardCtrl
Var /GLOBAL SaveItUltraCardCtrl
Var /GLOBAL SaveItStartBtnCtrl

Var /GLOBAL SaveItUserName
Var /GLOBAL SaveItSelectedEdition

# Reusable HALFTONE bitmap scaler: scales $R8 (srcW=$R6, srcH=$R7) to ($R1 x $R2), outputs HBITMAP in $R9
!macro SaveItScaleBitmap SRC_BMP SRC_W SRC_H DST_W DST_H OUT_BMP
  StrCpy $R8 ${SRC_BMP}
  StrCpy $R6 ${SRC_W}
  StrCpy $R7 ${SRC_H}
  StrCpy $R1 ${DST_W}
  StrCpy $R2 ${DST_H}
  Call SaveItScaleBitmapHelper
  StrCpy ${OUT_BMP} $R9
!macroend

!macro customHeader
  ManifestDPIAware true
  Caption "Save It Installer"
!macroend

!macro customInit
  InitPluginsDir
  StrCpy $SaveItWindowConfigured "0"
  StrCpy $SaveItSelectedEdition "Pro"
  StrCpy $SaveItUserName ""

  # Pre-populate saved name/edition if re-running installer over existing setup
  ReadRegStr $0 HKCU "Software\SaveIt" "UserName"
  ${If} $0 != ""
    StrCpy $SaveItUserName $0
  ${EndIf}
  ReadRegStr $0 HKCU "Software\SaveIt" "Edition"
  ${If} $0 == "Standard"
  ${OrIf} $0 == "Pro"
  ${OrIf} $0 == "Ultra"
    StrCpy $SaveItSelectedEdition $0
  ${EndIf}

  File "/oname=$PLUGINSDIR\installerSetup.bmp" "${BUILD_RESOURCES_DIR}\installerSetup.bmp"
  File "/oname=$PLUGINSDIR\installerHero.bmp" "${BUILD_RESOURCES_DIR}\installerHero.bmp"
  File "/oname=$PLUGINSDIR\tierStandardOn.bmp" "${BUILD_RESOURCES_DIR}\tierStandardOn.bmp"
  File "/oname=$PLUGINSDIR\tierStandardOff.bmp" "${BUILD_RESOURCES_DIR}\tierStandardOff.bmp"
  File "/oname=$PLUGINSDIR\tierProOn.bmp" "${BUILD_RESOURCES_DIR}\tierProOn.bmp"
  File "/oname=$PLUGINSDIR\tierProOff.bmp" "${BUILD_RESOURCES_DIR}\tierProOff.bmp"
  File "/oname=$PLUGINSDIR\tierUltraOn.bmp" "${BUILD_RESOURCES_DIR}\tierUltraOn.bmp"
  File "/oname=$PLUGINSDIR\tierUltraOff.bmp" "${BUILD_RESOURCES_DIR}\tierUltraOff.bmp"
  File "/oname=$PLUGINSDIR\btnStartInstall.bmp" "${BUILD_RESOURCES_DIR}\btnStartInstall.bmp"
!macroend

!macro customInstallMode
  ${If} $hasPerMachineInstallation == "1"
    StrCpy $isForceMachineInstall "1"
  ${Else}
    StrCpy $isForceCurrentInstall "1"
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  # Step 1 Page: Enter Name + Choose Edition (Standard, Pro, Ultra) inside purple panel
  Page custom SaveItPersonalizePageCreate SaveItPersonalizePageLeave
  # Step 2 Page: Full-bleed progress bar installation inside purple panel
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW SaveItModernInstShow
!macroend

!macro customFinishPage
  # Single-window streamlined installer: launches app automatically at 100%
!macroend

!macro customInstall
  # Persist user's chosen Name & Edition to Registry and $APPDATA\save-it\install-profile.json
  WriteRegStr HKCU "Software\SaveIt" "UserName" "$SaveItUserName"
  WriteRegStr HKCU "Software\SaveIt" "Edition" "$SaveItSelectedEdition"

  # Escape quotes/backslashes in user name before writing JSON
  Push "$SaveItUserName"
  Call SaveItSanitizeJsonString
  Pop $R8

  SetShellVarContext current
  CreateDirectory "$APPDATA\${APP_PRODUCT_FILENAME}"
  CreateDirectory "$APPDATA\save-it"

  FileOpen $R9 "$APPDATA\save-it\install-profile.json" w
  ${If} $R9 != ""
    FileWrite $R9 '{$\r$\n  "userName": "$R8",$\r$\n  "edition": "$SaveItSelectedEdition"$\r$\n}$\r$\n'
    FileClose $R9
  ${EndIf}

  # Also write to productFilename dir ("Save It") in case Electron resolves userData to productName
  FileOpen $R9 "$APPDATA\Save It\install-profile.json" w
  ${If} $R9 != ""
    FileWrite $R9 '{$\r$\n  "userName": "$R8",$\r$\n  "edition": "$SaveItSelectedEdition"$\r$\n}$\r$\n'
    FileClose $R9
  ${EndIf}

  ${IfNot} ${Silent}
    FindWindow $R0 "#32770" "" $HWNDPARENT
    GetDlgItem $R1 $R0 1004
    SendMessage $R1 0x0402 100 0
    Sleep 350
    HideWindow
    Call SaveItCleanupGdiObjects
    ${If} ${isUpdated}
      StrCpy $1 "--updated"
    ${Else}
      StrCpy $1 ""
    ${EndIf}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    !insertmacro quitSuccess
  ${EndIf}
!macroend

Function SaveItSanitizeJsonString
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  StrCpy $1 ""
  StrLen $2 $0
  StrCpy $3 0
  ${DoWhile} $3 < $2
    StrCpy $4 $0 1 $3
    ${If} $4 == '"'
      StrCpy $1 "$1'"
    ${ElseIf} $4 == "\"
      StrCpy $1 "$1/"
    ${Else}
      StrCpy $1 "$1$4"
    ${EndIf}
    IntOp $3 $3 + 1
  ${Loop}
  StrCpy $0 $1
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

Function SaveItScaleBitmapHelper
  # Input: $R8=srcHBITMAP, $R6=srcW, $R7=srcH, $R1=dstW, $R2=dstH -> Output: $R9=scaledHBITMAP
  StrCpy $R9 0
  ${If} $R8 == 0
    Return
  ${EndIf}
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6

  System::Call "user32::GetDC(p $HWNDPARENT) p.r1"
  System::Call "gdi32::CreateCompatibleDC(p r1) p.r2"
  System::Call "gdi32::CreateCompatibleDC(p r1) p.r3"
  System::Call "gdi32::CreateCompatibleBitmap(p r1, i $R1, i $R2) p.r4"
  StrCpy $R9 $4

  System::Call "gdi32::SelectObject(p r2, p $R8) p.r5"
  System::Call "gdi32::SelectObject(p r3, p $R9) p.r6"
  System::Call "gdi32::SetStretchBltMode(p r3, i 4)"
  System::Call "gdi32::SetBrushOrgEx(p r3, i 0, i 0, p 0)"
  System::Call "gdi32::StretchBlt(p r3, i 0, i 0, i $R1, i $R2, p r2, i 0, i 0, i $R6, i $R7, i 0x00CC0020)"

  System::Call "gdi32::SelectObject(p r2, p r5)"
  System::Call "gdi32::SelectObject(p r3, p r6)"
  System::Call "gdi32::DeleteDC(p r2)"
  System::Call "gdi32::DeleteDC(p r3)"
  System::Call "user32::ReleaseDC(p $HWNDPARENT, p r1)"

  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
FunctionEnd

Function SaveItEnsureFramelessClientSize
  # Configures $HWNDPARENT once to exact 680x400 DPI-scaled client size and hides legacy NSIS chrome
  System::Call 'user32::SetWindowTextW(p $HWNDPARENT, w "Save It Installer")'

  ${If} $SaveItWindowConfigured == "1"
    Return
  ${EndIf}

  System::Call "user32::GetDC(p 0) p.r1"
  System::Call "gdi32::GetDeviceCaps(p r1, i 88) i.r2"
  System::Call "user32::ReleaseDC(p 0, p r1)"
  ${If} $2 <= 0
    StrCpy $2 96
  ${EndIf}
  StrCpy $SaveItDpi $2

  IntOp $SaveItClientW 680 * $SaveItDpi
  IntOp $SaveItClientW $SaveItClientW / 96
  IntOp $SaveItClientH 400 * $SaveItDpi
  IntOp $SaveItClientH $SaveItClientH / 96

  System::Call "user32::GetWindowLongW(p $HWNDPARENT, i -16) i.r6"
  System::Call "user32::GetWindowLongW(p $HWNDPARENT, i -20) i.r7"

  System::Call "*(i 0, i 0, i $SaveItClientW, i $SaveItClientH) p.r5"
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
  StrCpy $SaveItWindowConfigured "1"
FunctionEnd

Function SaveItHideOuterControlsExcept
  # Expects $R0 = active inner child dialog HWND to preserve
  System::Call "user32::GetWindow(p $HWNDPARENT, i 5) p.r1"
  ${DoWhile} $1 != 0
    ${If} $1 != $R0
      ShowWindow $1 ${SW_HIDE}
    ${EndIf}
    System::Call "user32::GetWindow(p r1, i 2) p.r1"
  ${Loop}
FunctionEnd

Function SaveItRefreshEditionCards
  ${If} $SaveItSelectedEdition == "Standard"
    SendMessage $SaveItStdCardCtrl 0x0172 0 $SaveItStdOnBmp
    SendMessage $SaveItProCardCtrl 0x0172 0 $SaveItProOffBmp
    SendMessage $SaveItUltraCardCtrl 0x0172 0 $SaveItUltraOffBmp
  ${ElseIf} $SaveItSelectedEdition == "Ultra"
    SendMessage $SaveItStdCardCtrl 0x0172 0 $SaveItStdOffBmp
    SendMessage $SaveItProCardCtrl 0x0172 0 $SaveItProOffBmp
    SendMessage $SaveItUltraCardCtrl 0x0172 0 $SaveItUltraOnBmp
  ${Else}
    SendMessage $SaveItStdCardCtrl 0x0172 0 $SaveItStdOffBmp
    SendMessage $SaveItProCardCtrl 0x0172 0 $SaveItProOnBmp
    SendMessage $SaveItUltraCardCtrl 0x0172 0 $SaveItUltraOffBmp
  ${EndIf}

  System::Call "user32::InvalidateRect(p $SaveItStdCardCtrl, p 0, i 1)"
  System::Call "user32::InvalidateRect(p $SaveItProCardCtrl, p 0, i 1)"
  System::Call "user32::InvalidateRect(p $SaveItUltraCardCtrl, p 0, i 1)"
FunctionEnd

Function SaveItOnSelectStandard
  Pop $0
  StrCpy $SaveItSelectedEdition "Standard"
  Call SaveItRefreshEditionCards
FunctionEnd

Function SaveItOnSelectPro
  Pop $0
  StrCpy $SaveItSelectedEdition "Pro"
  Call SaveItRefreshEditionCards
FunctionEnd

Function SaveItOnSelectUltra
  Pop $0
  StrCpy $SaveItSelectedEdition "Ultra"
  Call SaveItRefreshEditionCards
FunctionEnd

Function SaveItOnClickStartInstall
  Pop $0
  # Trigger NSIS Next button (ID 1 on $HWNDPARENT) -> invokes SaveItPersonalizePageLeave
  GetDlgItem $1 $HWNDPARENT 1
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 $1
FunctionEnd

Function SaveItPersonalizePageCreate
  ${If} ${Silent}
    Abort
  ${EndIf}

  Call SaveItEnsureFramelessClientSize

  nsDialogs::Create 1018
  Pop $SaveItSetupDialog
  ${If} $SaveItSetupDialog == error
    Abort
  ${EndIf}

  StrCpy $R0 $SaveItSetupDialog
  Call SaveItHideOuterControlsExcept
  System::Call "user32::SetWindowPos(p $SaveItSetupDialog, p 0, i 0, i 0, i $SaveItClientW, i $SaveItClientH, i 0x0014)"

  # 1. Load & scale Step 1 1360x800 split-wave setup background
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\installerSetup.bmp", i 0, i 0, i 0, i 0x2010) p.s'
  Pop $SaveItSetupRawBmp
  !insertmacro SaveItScaleBitmap $SaveItSetupRawBmp 1360 800 $SaveItClientW $SaveItClientH $SaveItSetupScaledBmp

  # 2. Compute DPI-scaled coordinates for interactive controls inside the purple panel
  # Tier cards: 2x = 150x76 at X=[796, 959, 1122], Y=392 (on 1360x800 grid)
  IntOp $R3 $SaveItClientW * 150
  IntOp $R3 $R3 / 1360
  IntOp $R4 $SaveItClientH * 76
  IntOp $R4 $R4 / 800

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierStandardOn.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItStdOnBmp
  System::Call "gdi32::DeleteObject(p r1)"

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierStandardOff.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItStdOffBmp
  System::Call "gdi32::DeleteObject(p r1)"

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierProOn.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItProOnBmp
  System::Call "gdi32::DeleteObject(p r1)"

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierProOff.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItProOffBmp
  System::Call "gdi32::DeleteObject(p r1)"

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierUltraOn.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItUltraOnBmp
  System::Call "gdi32::DeleteObject(p r1)"

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\tierUltraOff.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 150 76 $R3 $R4 $SaveItUltraOffBmp
  System::Call "gdi32::DeleteObject(p r1)"

  # Start Installation CTA Button: 2x = 476x88 at X=796, Y=532 (on 1360x800 grid)
  IntOp $8 $SaveItClientW * 476
  IntOp $8 $8 / 1360
  IntOp $9 $SaveItClientH * 88
  IntOp $9 $9 / 800

  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\btnStartInstall.bmp", i 0, i 0, i 0, i 0x2010) p.r1'
  !insertmacro SaveItScaleBitmap $1 476 88 $8 $9 $SaveItStartBtnBmp
  System::Call "gdi32::DeleteObject(p r1)"

  # 3. Create Borderless Clean Name Input inside the pre-rendered rounded white container
  # White box is 2x: x=796..1272, y=224..304 -> inner padded edit area 2x: x=820, y=246, w=428, h=42
  IntOp $1 $SaveItClientW * 820
  IntOp $1 $1 / 1360
  IntOp $2 $SaveItClientH * 246
  IntOp $2 $2 / 800
  IntOp $3 $SaveItClientW * 428
  IntOp $3 $3 / 1360
  IntOp $4 $SaveItClientH * 42
  IntOp $4 $4 / 800

  # WS_CHILD | WS_VISIBLE | WS_TABSTOP | ES_AUTOHSCROLL = 0x50010080 (no sunken WS_EX_CLIENTEDGE border!)
  nsDialogs::CreateControl "EDIT" 0x50010080 0 $1u $2u $3u $4u "$SaveItUserName"
  Pop $SaveItNameInput
  System::Call "user32::SetWindowPos(p $SaveItNameInput, p 0, i r1, i r2, i r3, i r4, i 0x0004)"

  # Crisp Segoe UI font scaled to DPI + CueBanner placeholder ("Type your name...")
  IntOp $5 15 * $SaveItDpi
  IntOp $5 $5 / 96
  IntOp $5 0 - $5
  System::Call 'gdi32::CreateFontW(i r5, i 0, i 0, i 0, i 500, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI") p.s'
  Pop $SaveItNameFont
  SendMessage $SaveItNameInput ${WM_SETFONT} $SaveItNameFont 1
  # EM_SETCUEBANNER = 0x1501 (wParam=1 keeps cue banner visible even when focused until user types!)
  System::Call 'user32::SendMessageW(p $SaveItNameInput, i 0x1501, i 1, w "Type your name...")'

  # 4. Create Clickable Bitmap Cards for Standard, Pro, and Ultra Editions
  # WS_CHILD | WS_VISIBLE | SS_BITMAP | SS_NOTIFY = 0x5000010E
  IntOp $2 $SaveItClientH * 392
  IntOp $2 $2 / 800

  # Standard Card (X = 796 / 1360)
  IntOp $1 $SaveItClientW * 796
  IntOp $1 $1 / 1360
  nsDialogs::CreateControl "STATIC" 0x5000010E 0 0 0 10u 10u ""
  Pop $SaveItStdCardCtrl
  System::Call "user32::SetWindowPos(p $SaveItStdCardCtrl, p 0, i r1, i r2, i $R3, i $R4, i 0x0004)"
  ${NSD_OnClick} $SaveItStdCardCtrl SaveItOnSelectStandard

  # Pro Card (X = 959 / 1360)
  IntOp $1 $SaveItClientW * 959
  IntOp $1 $1 / 1360
  nsDialogs::CreateControl "STATIC" 0x5000010E 0 0 0 10u 10u ""
  Pop $SaveItProCardCtrl
  System::Call "user32::SetWindowPos(p $SaveItProCardCtrl, p 0, i r1, i r2, i $R3, i $R4, i 0x0004)"
  ${NSD_OnClick} $SaveItProCardCtrl SaveItOnSelectPro

  # Ultra Card (X = 1122 / 1360)
  IntOp $1 $SaveItClientW * 1122
  IntOp $1 $1 / 1360
  nsDialogs::CreateControl "STATIC" 0x5000010E 0 0 0 10u 10u ""
  Pop $SaveItUltraCardCtrl
  System::Call "user32::SetWindowPos(p $SaveItUltraCardCtrl, p 0, i r1, i r2, i $R3, i $R4, i 0x0004)"
  ${NSD_OnClick} $SaveItUltraCardCtrl SaveItOnSelectUltra

  # 5. Create Clickable "Start Installation" Bitmap Button (X=796, Y=532, W=476, H=88 on 1360x800)
  IntOp $1 $SaveItClientW * 796
  IntOp $1 $1 / 1360
  IntOp $2 $SaveItClientH * 532
  IntOp $2 $2 / 800
  nsDialogs::CreateControl "STATIC" 0x5000010E 0 0 0 10u 10u ""
  Pop $SaveItStartBtnCtrl
  System::Call "user32::SetWindowPos(p $SaveItStartBtnCtrl, p 0, i r1, i r2, i r8, i r9, i 0x0004)"
  SendMessage $SaveItStartBtnCtrl 0x0172 0 $SaveItStartBtnBmp
  ${NSD_OnClick} $SaveItStartBtnCtrl SaveItOnClickStartInstall

  # Set pointer hand cursor (IDC_HAND = 32649) on clickable cards & Start button via GCLP_HCURSOR (-12)
  System::Call "user32::LoadCursorW(p 0, p 32649) p.s"
  Pop $SaveItHandCursor

  # 6. Place full-bleed background bitmap control at Z-bottom (HWND_BOTTOM = 1)
  System::Call "kernel32::GetModuleHandleW(p 0) p.r7"
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i $SaveItClientW, i $SaveItClientH, p $SaveItSetupDialog, p 0, p r7, p 0) p.s'
  Pop $SaveItSetupBgCtrl
  SendMessage $SaveItSetupBgCtrl 0x0172 0 $SaveItSetupScaledBmp
  System::Call "user32::SetWindowPos(p $SaveItSetupBgCtrl, p 1, i 0, i 0, i $SaveItClientW, i $SaveItClientH, i 0x0010)"

  # Bring interactive controls cleanly above background
  System::Call "user32::SetWindowPos(p $SaveItNameInput, p 0, i 0, i 0, i 0, i 0, i 0x0003)"
  System::Call "user32::SetWindowPos(p $SaveItStdCardCtrl, p 0, i 0, i 0, i 0, i 0, i 0x0003)"
  System::Call "user32::SetWindowPos(p $SaveItProCardCtrl, p 0, i 0, i 0, i 0, i 0, i 0x0003)"
  System::Call "user32::SetWindowPos(p $SaveItUltraCardCtrl, p 0, i 0, i 0, i 0, i 0, i 0x0003)"
  System::Call "user32::SetWindowPos(p $SaveItStartBtnCtrl, p 0, i 0, i 0, i 0, i 0, i 0x0003)"

  Call SaveItRefreshEditionCards

  # Make outer invisible Next button default so pressing Enter in Name input starts installation!
  GetDlgItem $1 $HWNDPARENT 1
  SendMessage $HWNDPARENT 0x0401 1 0
  System::Call "user32::SetFocus(p $SaveItNameInput)"
  System::Call "user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x0585)"

  nsDialogs::Show
FunctionEnd

Function SaveItPersonalizePageLeave
  ${NSD_GetText} $SaveItNameInput $0

  # Trim leading/trailing spaces
  Push $0
  Call SaveItTrimWhitespace
  Pop $0

  ${If} $0 == ""
    MessageBox MB_OK|MB_ICONINFORMATION "Please enter your name before starting the installation."
    System::Call "user32::SetFocus(p $SaveItNameInput)"
    Abort
  ${EndIf}

  StrCpy $SaveItUserName $0
FunctionEnd

Function SaveItTrimWhitespace
  Exch $R1
  Push $R2
  LoopLeft:
    StrCpy $R2 "$R1" 1
    StrCmp "$R2" " " TrimLeft
    StrCmp "$R2" "$\t" TrimLeft
    Goto LoopRight
  TrimLeft:
    StrCpy $R1 "$R1" "" 1
    Goto LoopLeft
  LoopRight:
    StrCpy $R2 "$R1" 1 -1
    StrCmp "$R2" " " TrimRight
    StrCmp "$R2" "$\t" TrimRight
    Goto DoneTrim
  TrimRight:
    StrCpy $R1 "$R1" -1
    Goto LoopRight
  DoneTrim:
    Pop $R2
    Exch $R1
FunctionEnd

Function SaveItModernInstShow
  ${If} ${Silent}
    Return
  ${EndIf}

  Call SaveItEnsureFramelessClientSize

  # Find active inner InstFiles child dialog ($R0)
  FindWindow $R0 "#32770" "" $HWNDPARENT
  Call SaveItHideOuterControlsExcept
  System::Call "user32::SetWindowPos(p $R0, p 0, i 0, i 0, i $SaveItClientW, i $SaveItClientH, i 0x0014)"

  # Keep only the live progress bar (ID 1004) inside $R0
  GetDlgItem $R1 $R0 1004
  System::Call "user32::GetWindow(p $R0, i 5) p.r1"
  ${DoWhile} $1 != 0
    ${If} $1 != $R1
      ShowWindow $1 ${SW_HIDE}
    ${EndIf}
    System::Call "user32::GetWindow(p r1, i 2) p.r1"
  ${Loop}

  # Load & scale Step 2 1360x800 Installing background
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\installerHero.bmp", i 0, i 0, i 0, i 0x2010) p.s'
  Pop $SaveItHeroBmp
  !insertmacro SaveItScaleBitmap $SaveItHeroBmp 1360 800 $SaveItClientW $SaveItClientH $SaveItScaledBmp

  ${If} $SaveItScaledBmp != 0
    System::Call "kernel32::GetModuleHandleW(p 0) p.r7"
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i $SaveItClientW, i $SaveItClientH, p $R0, p 0, p r7, p 0) p.s'
    Pop $SaveItBgCtrl
    SendMessage $SaveItBgCtrl 0x0172 0 $SaveItScaledBmp
    System::Call "user32::SetWindowPos(p $SaveItBgCtrl, p 1, i 0, i 0, i $SaveItClientW, i $SaveItClientH, i 0x0010)"
  ${EndIf}

  # Style progress bar ($R1): flat borderless pure white track (#FFFFFF) + solid azure fill (#0090ED)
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
  IntOp $1 $SaveItClientW * 588
  IntOp $1 $1 / 1000
  IntOp $2 $SaveItClientH * 456
  IntOp $2 $2 / 1000
  IntOp $3 $SaveItClientW * 340
  IntOp $3 $3 / 1000
  IntOp $4 $SaveItClientH * 46
  IntOp $4 $4 / 1000

  System::Call "user32::SetWindowPos(p $R1, p 0, i r1, i r2, i r3, i r4, i 0x0060)"
  System::Call "user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x0585)"
FunctionEnd

Function SaveItCleanupGdiObjects
  ${If} $SaveItNameFont != 0
    System::Call "gdi32::DeleteObject(p $SaveItNameFont)"
    StrCpy $SaveItNameFont 0
  ${EndIf}
  ${If} $SaveItSetupRawBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItSetupRawBmp)"
    StrCpy $SaveItSetupRawBmp 0
  ${EndIf}
  ${If} $SaveItSetupScaledBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItSetupScaledBmp)"
    StrCpy $SaveItSetupScaledBmp 0
  ${EndIf}
  ${If} $SaveItHeroBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItHeroBmp)"
    StrCpy $SaveItHeroBmp 0
  ${EndIf}
  ${If} $SaveItScaledBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItScaledBmp)"
    StrCpy $SaveItScaledBmp 0
  ${EndIf}
  ${If} $SaveItStdOnBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItStdOnBmp)"
    StrCpy $SaveItStdOnBmp 0
  ${EndIf}
  ${If} $SaveItStdOffBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItStdOffBmp)"
    StrCpy $SaveItStdOffBmp 0
  ${EndIf}
  ${If} $SaveItProOnBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItProOnBmp)"
    StrCpy $SaveItProOnBmp 0
  ${EndIf}
  ${If} $SaveItProOffBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItProOffBmp)"
    StrCpy $SaveItProOffBmp 0
  ${EndIf}
  ${If} $SaveItUltraOnBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItUltraOnBmp)"
    StrCpy $SaveItUltraOnBmp 0
  ${EndIf}
  ${If} $SaveItUltraOffBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItUltraOffBmp)"
    StrCpy $SaveItUltraOffBmp 0
  ${EndIf}
  ${If} $SaveItStartBtnBmp != 0
    System::Call "gdi32::DeleteObject(p $SaveItStartBtnBmp)"
    StrCpy $SaveItStartBtnBmp 0
  ${EndIf}
FunctionEnd

!endif
