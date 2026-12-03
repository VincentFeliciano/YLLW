; YLLW per-user installer (called milk crate before 0.5.0). Built with makensis directly (no wine needed).
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!define APPNAME "YLLW"
!define EXENAME "YLLW.exe"
; Names from before the rename, so an update cleans them up.
!define OLDNAME "milk crate"
!define OLDEXE "milk crate.exe"
!define VERSION "0.5.12"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\app.milkcrate.desktop"
!ifndef SRC
  !define SRC "..\dist\win-unpacked"
!endif
!ifndef OUT
  !define OUT "..\dist\yllw-setup-${VERSION}.exe"
!endif

Name "${APPNAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${APPNAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "V"
VIAddVersionKey "LegalCopyright" "V"

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APPNAME}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; The in-app updater runs this setup with /S /RELAUNCH: wait for the app to close,
; update in place, then open it again.
Var Relaunch
Function .onInit
  StrCpy $Relaunch "0"
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RELAUNCH" $R1
  ${IfNot} ${Errors}
    StrCpy $Relaunch "1"
  ${EndIf}
FunctionEnd

; Waits for the exe named in $R5 to close, and closes it after about 10 seconds.
Function WaitForExe
  StrCpy $R2 0
  ${Do}
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /c tasklist /FI "IMAGENAME eq $R5" /NH | "$SYSDIR\find.exe" /I "$R5"'
    Pop $R3
    Pop $R4
    ${If} $R3 != "0"
      Return
    ${EndIf}
    IntOp $R2 $R2 + 1
    ${If} $R2 > 20
      nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "$R5"'
      Sleep 1000
      Return
    ${EndIf}
    Sleep 500
  ${Loop}
FunctionEnd

Function WaitForApp
  StrCpy $R5 "${OLDEXE}"
  Call WaitForExe
  StrCpy $R5 "${EXENAME}"
  Call WaitForExe
FunctionEnd

Section "Install"
  ${If} $Relaunch == "1"
    Call WaitForApp
  ${EndIf}
  SetOutPath "$INSTDIR"
  ; Remove the milk crate exe, uninstaller and shortcuts when updating an older install.
  Delete "$INSTDIR\${OLDEXE}"
  Delete "$INSTDIR\Uninstall ${OLDNAME}.exe"
  Delete "$SMPROGRAMS\${OLDNAME}.lnk"
  Delete "$DESKTOP\${OLDNAME}.lnk"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall ${APPNAME}.exe"
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "V"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXENAME}"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall ${APPNAME}.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" "$0"
  ${If} $Relaunch == "1"
    Exec '"$INSTDIR\${EXENAME}"'
  ${EndIf}
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${OLDNAME}.lnk"
  Delete "$DESKTOP\${OLDNAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
