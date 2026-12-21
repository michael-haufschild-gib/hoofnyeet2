-- No song-dependent grader. Exercise immediate and rolled pairs at both real time limits.
local J=require("../work/cli/Fury/shared/js")
local book=require("../work/cli/Fury/shared/game_footwork")
local R=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
local N=require("../work/cli/Fury/shared/Native")
local function grade(figure,interval,spread,hz,reverse,roll)
    local fingers=R.PracticeFingers()
    local previous={mode="ready"}
    local origin=50000000.125
    local nextFrame=origin
    local last=origin
    local function update(now)
        while nextFrame<now do
            previous=R.advancePractice(figure,previous,R.practiceTick(nextFrame))
            nextFrame+=1000/hz
        end
    end
    for i,box in J.iter(R.moveStrip(figure)) do
        local pads=R.MOVE_CALLS[box.key].pads
        for j=0,pads.length-1 do
            local key=pads[if reverse then pads.length-j-1 else j]
            local when=origin+i*interval+j*spread
            update(when)
            local down=fingers.down(key,key,when)
            previous=R.practicePress(figure,previous,down)
            if roll then fingers.up(key) end
            last=when
        end
        if not roll then for _,key in J.iter(pads) do fingers.up(key) end end
    end
    update(last+130)
    local result=R.advancePractice(figure,previous,R.practiceTick(last+130))
    if R.earnedSide(figure,result)~=figure.side then return false end
    local before=N.key(result.tape)
    assert(R.practicePrompt(figure,result)=="Nailed it!")
    assert(before==N.key(result.tape),"feedback mutated the physical actions")
    return true
end
local count,negatives=0,0
for _,figure in J.iter(book.FOOTWORK) do
    for _,hz in ipairs({30,40,45,48,60,72,80,90,120,144}) do
        for _,reverse in ipairs({false,true}) do
            for _,roll in ipairs({false,true}) do
                for _,timing in ipairs({{81,0},{150,15},{350,33}}) do
                    assert(grade(figure,timing[1],timing[2],hz,reverse,roll),figure.code)
                    count+=1
                end
            end
        end
    end
    assert(not grade(figure,350.001,33,30,false,true),figure.code)
    negatives+=1
    for _,note in J.iter(figure.notes) do
        if #note.key==2 then
            assert(not grade(figure,180,33.001,60,true,false))
            negatives+=1
            break
        end
    end
end
assert(count==6000)
print("All 50 moves, both chord orders, lift or hold, 10 frame cadences, positive and negative timings",count,negatives)
