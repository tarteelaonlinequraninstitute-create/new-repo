#!/usr/bin/env python3
"""Generates original flat SVG illustrations (no text, no Arabic letters) for course cards and blog covers."""
import os
OUT=os.path.join(os.path.dirname(__file__),'..','assets','img','courses')
EM,EMD,EML,GOLD,IV='#0b6b4d','#064e3b','#e8f4ee','#c9a24a','#faf8f1'
def wrap(body,bg1=EM,bg2=EMD):
    star="M40 6l9.6 14.4L66 16l-4.4 16.4L74 40 61.6 47.6 66 64l-16.4-4.4L40 74l-9.6-14.4L14 64l4.4-16.4L6 40l12.4-7.6L14 16l16.4 4.4z"
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient><radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><path d="{star}" fill="none" stroke="{GOLD}" stroke-opacity=".2" stroke-width="1.3"/></pattern></defs><rect width="800" height="450" fill="url(#g)"/><rect width="800" height="450" fill="url(#p)"/><circle cx="400" cy="235" r="210" fill="url(#glow)"/>{body}</svg>'''
def sparkle(x,y,s=1,c=GOLD):
    return f'<path transform="translate({x} {y}) scale({s})" d="M0-14C1-5 5-1 14 0 5 1 1 5 0 14-1 5-5 1-14 0-5-1-1-5 0-14z" fill="{c}"/>'
def book(cx,cy,w=300,h=170,page=IV):
    hw=w/2
    return f'''<g transform="translate({cx} {cy})"><path d="M0 {h*.5} L{-hw-14} {h*.38} L{-hw-14} {-h*.42} L0 {-h*.28}Z" fill="#0a3d2e" opacity=".55"/><path d="M0 {h*.45} L{-hw} {h*.3} L{-hw} {-h*.5} Q{-hw/2} {-h*.62} 0 {-h*.34}Z" fill="{page}"/><path d="M0 {h*.45} L{hw} {h*.3} L{hw} {-h*.5} Q{hw/2} {-h*.62} 0 {-h*.34}Z" fill="#f1ead6"/><path d="M0 {-h*.34} L0 {h*.45}" stroke="{GOLD}" stroke-width="3"/>{''.join(f'<path d="M{-hw+22} {-h*.34+i*26} Q{-hw/2} {-h*.46+i*26} -16 {-h*.3+i*26}" stroke="#b9c9bf" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M16 {-h*.3+i*26} Q{hw/2} {-h*.46+i*26} {hw-22} {-h*.34+i*26}" stroke="#cdbf94" stroke-width="5" fill="none" stroke-linecap="round"/>' for i in range(1,5))}</g>'''
def stand(cx,y):
    return f'<g stroke="{GOLD}" stroke-width="10" stroke-linecap="round"><path d="M{cx-90} {y+95} L{cx+90} {y-5}"/><path d="M{cx+90} {y+95} L{cx-90} {y-5}"/></g>'
def laptop(cx,cy,w=330,screen=IV):
    return f'<g transform="translate({cx} {cy})"><rect x="{-w/2}" y="-150" width="{w}" height="190" rx="14" fill="#0a3d2e"/><rect x="{-w/2+12}" y="-138" width="{w-24}" height="166" rx="8" fill="{screen}"/><path d="M{-w/2-30} 40 H{w/2+30} L{w/2+10} 62 H{-w/2-10}Z" fill="#cfd9d3"/></g>'
def person(cx,cy,skin='#e0ac81',top=GOLD,hair='#2b1d14',scale=1,hijab=None,kufi=False,kid=False):
    s=scale
    head=44 if not kid else 52
    body=f'<path d="M{-80} 120 Q{-80} 20 0 20 Q80 20 80 120Z" fill="{top}"/>'
    if hijab:
        h=f'<path d="M-62 18 Q-70 -70 0 -82 Q70 -70 62 18 Q40 130 0 130 Q-40 130 -62 18Z" fill="{hijab}"/><ellipse cx="0" cy="-12" rx="38" ry="44" fill="{skin}"/>'
    else:
        h=f'<circle cx="0" cy="-14" r="{head}" fill="{skin}"/><path d="M{-head} -22 Q{-head} {-14-head-6} 0 {-14-head-6} Q{head} {-14-head-6} {head} -22 Q{head*.6} -42 0 -40 Q{-head*.6} -42 {-head} -22Z" fill="{hair}"/>'
        if kufi: h+=f'<path d="M{-head+4} -36 Q0 {-14-head-14} {head-4} -36Z" fill="#fff"/>'
    face=''
    if kid or hijab is None:
        face=f'<circle cx="-15" cy="-12" r="4" fill="#2b1d14"/><circle cx="15" cy="-12" r="4" fill="#2b1d14"/><path d="M-12 6 Q0 18 12 6" stroke="#8a4b2d" stroke-width="4" fill="none" stroke-linecap="round"/>' if kid else ''
    return f'<g transform="translate({cx} {cy}) scale({s})">{body}{h}{face}</g>'
def screen_avatar(cx,cy,r=34,col=EM):
    return f'<circle cx="{cx}" cy="{cy-8}" r="{r*.45}" fill="{col}"/><path d="M{cx-r} {cy+r*.8} Q{cx-r} {cy+r*.2} {cx} {cy+r*.2} Q{cx+r} {cy+r*.2} {cx+r} {cy+r*.8}Z" fill="{col}"/>'
S={}
# 1 reading
S['online-quran-reading-classes']=wrap(stand(400,260)+book(400,215)+sparkle(190,120,1.1)+sparkle(620,110,.9)+sparkle(660,300,.7)+sparkle(150,300,.6))
# 2 noorani qaida: blocks
def block(x,y,c,marks):
    return f'<g transform="translate({x} {y})"><rect width="120" height="120" rx="18" fill="{c}"/><rect x="6" y="6" width="108" height="108" rx="14" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>{marks}</g>'
dots=lambda pts:''.join(f'<circle cx="{x}" cy="{y}" r="9" fill="#fff"/>' for x,y in pts)
S['noorani-qaida-classes']=wrap(
 block(210,215,GOLD,dots([(60,38),(36,80),(84,80)]))+block(340,215,'#f1ead6','<path d="M25 78 Q60 28 95 78" stroke="#0b6b4d" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="60" cy="96" r="8" fill="#0b6b4d"/>')+block(470,215,'#e8f4ee','<path d="M30 40 H90 M30 80 H90" stroke="#064e3b" stroke-width="12" stroke-linecap="round"/><circle cx="60" cy="60" r="9" fill="#c9a24a"/>')+
 block(275,95,'#e8f4ee','<path d="M60 26 V94" stroke="#0b6b4d" stroke-width="14" stroke-linecap="round"/><circle cx="60" cy="100" r="0" fill="#0b6b4d"/>')+block(405,95,GOLD,'<circle cx="60" cy="60" r="28" fill="none" stroke="#fff" stroke-width="12"/>')+
 '<g transform="translate(610 290) rotate(-35)"><rect width="150" height="22" rx="6" fill="#f1ead6"/><path d="M150 0 L185 11 L150 22Z" fill="#e0ac81"/><path d="M175 6 L185 11 L175 16Z" fill="#2b1d14"/><rect width="22" height="22" rx="4" fill="#c9a24a"/></g>'+sparkle(650,110,1)+sparkle(160,110,.8))
# 3 tajweed: book + sound waves
waves=''.join(f'<path d="M{400+d*(70+i*34)} {215-28-i*14} Q{400+d*(92+i*34)} 215 {400+d*(70+i*34)} {215+28+i*14}" stroke="{GOLD}" stroke-opacity="{1-i*.22}" stroke-width="9" fill="none" stroke-linecap="round"/>' for i in range(3) for d in (-1,1))
bars=''.join(f'<rect x="{300+i*22}" y="{360-h/2}" width="12" height="{h}" rx="6" fill="#fff" fill-opacity=".85"/>' for i,h in enumerate([30,56,84,46,96,60,34,70,42]))
S['quran-with-tajweed']=wrap(waves.replace('translate','translate')+book(400,200,260,150)+bars+sparkle(180,100,1)+sparkle(640,95,.8))
# 4 hifz: closed book with bookmark and star
S['hifz-ul-quran-program']=wrap(
 '<g transform="translate(400 230)"><rect x="-120" y="-130" width="240" height="260" rx="18" fill="#0a3d2e"/><rect x="-108" y="-118" width="216" height="236" rx="12" fill="#064e3b" stroke="#c9a24a" stroke-width="4"/><path d="M0 -70 L18 -22 L70 -22 L28 8 L44 58 L0 28 L-44 58 L-28 8 L-70 -22 L-18 -22Z" fill="#c9a24a"/><path d="M60 -130 V-30 L82 -50 L104 -30 V-130Z" fill="#e0ac81"/></g>'+
 sparkle(200,130,1.3)+sparkle(600,120,1)+sparkle(640,300,.8)+sparkle(170,320,.7)+sparkle(540,70,.6))
# 5 kids
S['quran-classes-for-kids']=wrap(laptop(400,255,360,'#e8f4ee')+screen_avatar(400,205,46,EM)+person(400,185,'#e8b98f','#e0852f','#2b1d14',.92,kid=True).replace('translate(400 185)','translate(250 250)')+sparkle(610,110,1)+sparkle(180,110,.8)+sparkle(640,330,.7))
# 6 adults
S['quran-classes-for-adults']=wrap(laptop(470,255,340,'#e8f4ee')+screen_avatar(470,205,44,GOLD)+person(250,250,'#c68642','#f1ead6','#2b1d14',1.0,kufi=True)+sparkle(640,110,1)+sparkle(160,110,.8))
# 7 female teachers
S['female-quran-teachers']=wrap(laptop(300,255,340,'#e8f4ee')+screen_avatar(300,205,44,EM)+person(560,240,'#e8b98f','#f1ead6','#2b1d14',1.05,hijab=GOLD)+sparkle(640,95,1)+sparkle(160,110,.8)+sparkle(420,80,.6))
# 8 islamic studies: mosque
S['islamic-studies']=wrap(
 '<g fill="#faf8f1"><path d="M290 340 V250 Q290 170 400 150 Q510 170 510 250 V340Z"/><rect x="270" y="330" width="260" height="22" rx="4" fill="#e8dfc4"/>'
 '<path d="M215 340 V190 L235 150 L255 190 V340Z"/><path d="M545 340 V190 L565 150 L585 190 V340Z"/></g>'
 '<path d="M400 150 V118" stroke="#c9a24a" stroke-width="6"/><path d="M412 98 A18 18 0 1 1 392 88 A14 14 0 1 0 412 98Z" fill="#c9a24a"/>'
 '<path d="M370 340 V285 Q400 250 430 285 V340Z" fill="#0b6b4d"/>'+'<g fill="#c9a24a"><circle cx="235" cy="138" r="7"/><circle cx="565" cy="138" r="7"/></g>'+sparkle(150,110,1)+sparkle(660,100,.9)+sparkle(110,240,.6)+sparkle(700,260,.7),'#0b6b4d','#053b2e')
# 9 duas: lantern
S['daily-duas-and-islamic-learning']=wrap(
 '<g transform="translate(400 225)"><path d="M0 -190 V-130" stroke="#c9a24a" stroke-width="6"/><path d="M-40 -130 H40 L52 -100 H-52Z" fill="#c9a24a"/><path d="M-52 -100 H52 L78 20 Q0 60 -78 20Z" fill="#faf8f1" opacity=".95"/><path d="M-30 -92 H30 L50 10 Q0 36 -50 10Z" fill="#f5d77a"/><path d="M-78 20 Q0 60 78 20 L58 110 H-58Z" fill="#c9a24a"/><path d="M-58 110 H58 L42 138 H-42Z" fill="#0a3d2e"/><path d="M0 -85 Q-18 -30 0 10 Q18 -30 0 -85Z" fill="#e8852f"/></g>'+sparkle(210,140,1.1)+sparkle(600,130,1)+sparkle(660,310,.7)+sparkle(160,320,.8))
# extra: world (blog 'families by country')
meridians=''.join(f'<ellipse cx="400" cy="225" rx="{rx}" ry="150" fill="none" stroke="#faf8f1" stroke-opacity=".5" stroke-width="4"/>' for rx in (50,100))
S['world']=wrap('<circle cx="400" cy="225" r="150" fill="#0a3d2e"/><circle cx="400" cy="225" r="150" fill="none" stroke="#faf8f1" stroke-width="5"/>'+meridians+'<path d="M250 225 H550 M265 160 H535 M265 290 H535" stroke="#faf8f1" stroke-opacity=".5" stroke-width="4"/>'+'<g fill="#c9a24a"><circle cx="455" cy="180" r="14"/><circle cx="345" cy="240" r="14"/><circle cx="470" cy="275" r="14"/></g>'+'<g transform="translate(580 120)">'+sparkle(0,0,1)+'</g>'+sparkle(220,110,.9))
os.makedirs(OUT,exist_ok=True)
for k,v in S.items(): open(os.path.join(OUT,k+'.svg'),'w').write(v)
print(len(S),'illustrations')
