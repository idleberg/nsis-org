!if 0 || 1
	!echo "spaced"
!else if 0 | 1
	!echo "single"
!else if 0 || 1
	!echo "double"
!endif

!if 0||1
	!echo "compact"
!else if 0|1
	!echo "single"
!else if 0||1
	!echo "double"
!endif

!if 0 | 1
	!echo "spaced"
!endif

!if 0|1
	!echo "compact"
!endif

!ifdef A | B
	!echo "spaced"
!endif

!ifdef A || B
	!echo "spaced"
!endif

!ifdef A|B
	!echo "compact"
!endif

!ifdef A||B
	!echo "compact"
!endif

!define /math X 1 | 2
!define /math X 1 || 2
!define /math X 1|2
!define /math X 1||2

!insertmacro M a | b
!insertmacro M a || b
!insertmacro M a|b
!insertmacro M a||b

${M} a | b
${M} a || b
${M} a|b
${M} a||b
${M} a |b
${M} a| b
${M} "a" | ${B}

StrCpy $0 $INSTDIR|$WINDIR
StrCpy $0 $INSTDIR | $WINDIR
