local J=require("../shared/js")
local sim=require("../shared/game_def").furySim
local source=require("../shared/games_fury_src_ui_selection")
local progress=require("../shared/games_fury_src_progress")
local retry=require("../shared/game_retry")
local clock=require("../shared/game_clock")
local codec=require("./Codec")
local Attempt={}

function Attempt.open(ticket,save,previous)
    assert(ticket.rules==sim.rules)
    local plan=ticket.plan
    local options=source.optionsFor(plan,save)
    if previous then
        options.resume=previous.checkpoint
        if previous.phase=="dead" then options.retry="death"
        else options.restarted=clock.furyClock(previous) end
    end
    local out=J.new(0)
    return sim.create(options,out),out
end

function Attempt.allowed(state)
    if retry.retryWaiting(state) or state.phase=="pick" or state.phase=="travel"
        or state.phase=="clear" then return nil end
    return if state.phase=="dead" then "again" else "restart"
end

function Attempt.park(run)
    local plan=run.ticket.plan
    if plan.free then return false end
    local saved=progress.bankFuryTime(run.save,run.state,plan.replacing,run.parked)
    if saved==run.save then return false end
    run.save=saved
    run.parked=saved.run
    return true
end

function Attempt.settle(run,event)
    local outcome=progress.furyOutcome(event)
    if J.nilish(outcome) then return nil end
    local plan=run.ticket.plan
    if plan.free then return nil end
    local nextSave=progress.bankFuryRun(run.save,run.state,outcome=="death",plan.replacing,run.parked)
    local changed=nextSave~=run.save
    if changed then run.parked=nil end
    run.save=nextSave
    return codec.witness(nextSave),changed
end
return Attempt
