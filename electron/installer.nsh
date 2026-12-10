; קובץ ההתקנה שיורד מהאתר מסתיים ב-1000 בתים: "KQLIC:" + הרישיון ב-base64 + רווחים (server/src/routes/license.js).
; בזמן ההתקנה מעתיקים אותם לתיקיית הנתונים של התוכנה, והיא קוראת משם את הרישיון. מתקין בלי נספח לא מושפע
!macro kqSaveLicense SOURCE FOLDER
  Push $0
  Push $1
  Push $2
  ClearErrors
  FileOpen $0 "${SOURCE}" r
  IfErrors kq_license_done
  FileSeek $0 -1000 END
  FileRead $0 $1
  FileClose $0
  StrCpy $2 $1 6
  StrCmp $2 "KQLIC:" 0 kq_license_done
  CreateDirectory "${FOLDER}"
  FileOpen $0 "${FOLDER}\installer-license.txt" w
  FileWrite $0 $1
  FileClose $0
  kq_license_done:
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro customInstall
  ; תמיד לתיקיית המשתמש, גם בהתקנה "לכל המשתמשים"
  SetShellVarContext current
  !insertmacro kqSaveLicense "$EXEPATH" "$APPDATA\kids-quiz"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend
