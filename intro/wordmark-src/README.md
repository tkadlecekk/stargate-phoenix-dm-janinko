# Intro wordmark ("Stargate Phoenix presents")

`index.html` sets the title over `bg.png` (a still of the opening shot; not stored - any 1280x720
frame works, or none). `intro/wordmark.png` is this page matted to a transparent full-frame picture
at 2x: screenshot it at 2560x1440 (`zoom: 2` on `body`) once on a black and once on a white
background; alpha = 1 - (white - black) / 255, colour = black / alpha.

Fonts: Cinzel and Michroma (Google Fonts, SIL Open Font License 1.1).
