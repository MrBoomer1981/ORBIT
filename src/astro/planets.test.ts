import { describe, expect, it } from 'vitest'
import { ephemeris, type Axes, type Vec3 } from './index'
import { eclipticAxes, orbitPath, planets, planetStates, type PlanetId } from './planets'

// NASA JPL Horizons API 1.2, retrieved 2026-12-19. See docs/planets.md.
// Rows correspond to epochs below. ICRF X,Y,Z (km), VX,VY,VZ (km/s).
const epochs = ['2000-01-01T12:00:00Z', '2024-04-08T18:00:00Z', '2026-12-19T00:00:00Z']
type Reference = [number, number, number, number, number, number]
// prettier-ignore
const horizons: Record<PlanetId|'earth',Reference[]> = {
  mercury: [
    [-19459351.85722036, -59928515.19312634, -29993311.35898009, 36.99547965454995, -8.528173119260357, -8.392369336230768],
    [-59095166.84645513, -12211638.9851008, -398552.0546574353, -0.9252806555465721, -40.51607682006634, -21.54783101163097],
    [-31836418.70595974, -55527459.73010736, -26363625.21149242, 33.43653324779334, -16.5332187353181, -12.29739569593487],
  ],
  venus: [
    [-107456405.3325817, -6924583.801930576, 3685256.902248867, 1.382637861437224, -32.017771281302, -14.49186057606442],
    [104034205.3164458, -26156442.72514452, -18351446.164698, 9.906515753706689, 30.67135224567028, 13.17430188340036],
    [-54285153.16125011, 83274808.43678406, 40906162.33488832, -30.33635023781664, -17.01632885893473, -5.737690854775184],
  ],
  earth: [
    [-26500945.98710609, 132757095.2487192, 57556578.84032085, -29.79419056188855, -5.018408841720492, -2.175548186292134],
    [-141613922.1747265, -44877162.14754935, -19452772.48834027, 9.24490475469695, -25.94778747595146, -11.24941675937888],
    [8455308.927531058, 134832344.0774206, 58446529.4591957, -30.21916952512416, 1.456748397734527, 0.6310367331137214],
  ],
  mars: [
    [208048215.2603865, 211154.3504270707, -5528460.194235459, 1.162475824337601, 23.91840950771438, 10.93917714395824],
    [152693146.198084, -126255868.743366, -62030408.27418832, 17.32405761959308, 18.26271889372252, 7.909307582355853],
    [-132148139.6749228, 186198490.2108693, 88968936.37101585, -19.48518990820266, -10.20042588660893, -4.153206337007399],
  ],
  jupiter: [
    [598567116.9709978, 409386959.6054279, 160894619.4119959, -7.909871473863137, 10.18356573498007, 4.557752151531201],
    [435946998.8757543, 563448746.6377261, 230897788.7090326, -10.78463981821252, 7.470117602708308, 3.464463813023872],
    [-587083095.7889339, 490964219.3976719, 224731434.6611982, -9.002919278672909, -8.36848073375996, -3.367843212472977],
  ],
  saturn: [
    [958384881.951358, 923715863.4156064, 340301040.9202915, -7.431216387587686, 6.110149450720473, 2.84279812289137],
    [1370502050.520619, -421095784.7967055, -232938368.7165774, 2.645341848633915, 8.462131649454617, 3.381008236966331],
    [1367615603.179392, 325391418.5504462, 75501642.03552307, -2.790821318603552, 8.613294811053013, 3.678224629603288],
  ],
  uranus: [
    [2158975117.321024, -1870910789.766597, -849968745.2902317, 4.637271501302071, 4.26281233225752, 1.801372876581215],
    [1789525697.486331, 2136359950.669747, 910337151.576914, -5.454622429327571, 3.497916415507278, 1.609136456180145],
    [1294153045.210516, 2390270716.839714, 1028553443.468776, -6.157461288392307, 2.450672939282428, 1.160386396007376],
  ],
  neptune: [
    [2515046810.543089, -3437773946.723153, -1469713461.249541, 4.465274685087266, 2.8882866187658, 1.071025104104708],
    [4466604720.358628, -163850401.5718232, -178261092.4372264, 0.2238508952685512, 5.067314669462209, 2.069369299591926],
    [4461460693.473471, 266489861.8633932, -1993385.927243946, -0.3408857994449043, 5.045220666777126, 2.072626838983923],
  ],
  io: [
    [399366.424494867, 115318.5981896766, 61654.35340174302, -5.440889075769931, 14.95639419032945, 7.0340073849794],
    [-408550.0661372889, -96494.00497609335, -52512.55788821974, 4.52872573232425, -15.08902389913096, -7.109261602205282],
    [318494.3791000919, -249039.5707273099, -113788.8324607445, 11.34189015661423, 11.84917873566123, 5.836193466034445],
  ],
  europa: [
    [-560765.0163664481, -320176.3413492236, -158397.4974237469, 7.477815876627331, -10.62870938331009, -4.844399021507462],
    [-62510.54178849538, -605303.2029132735, -288553.7674960895, 13.61923648684297, -1.384112121093736, -0.3199475855360749],
    [532637.8151317806, -383015.5792302318, -168101.4318702595, 8.410630468758562, 9.62050596086324, 4.702449030381366],
  ],
  ganymede: [
    [-820896.4262601399, -615570.6389432144, -304564.4858763201, 6.993082723890507, -7.553833871569926, -3.525801191851452],
    [-949495.8733886222, -443293.2771116865, -227466.5419250186, 5.065161073569871, -8.695135053012246, -4.091080613665953],
    [639452.0570386234, 769331.7556953898, 379459.4846611611, -8.709326529111712, 5.941200734891407, 2.708796974858995],
  ],
  callisto: [
    [324561.5629959207, 1673746.011301405, 796232.3968608233, -8.07336995379945, 1.379743703003041, 0.5344145604502097],
    [-1247240.64044683, 1291443.341255379, 590186.1309422322, -6.171814600506676, -4.811243007443226, -2.358599627051749],
    [-1019260.7204283, 1443141.725445232, 664975.1934667395, -6.915701798894967, -3.913742230029115, -1.947207500114654],
  ],
}

const ids = Object.keys(planets) as PlanetId[]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const norm = (v: Vec3) => Math.hypot(...v)
const unit = (v: Vec3) => v.map((x) => x / norm(v)) as Vec3
const back = (v: Vec3, axes: Axes) => axes.map((axis) => dot(axis, v)) as Vec3
const arcsec = (a: Vec3, b: Vec3) => (2 * Math.asin(norm(sub(unit(a), unit(b))) / 2) * 648000) / Math.PI

const samples = epochs.map((utc, i) => {
  const date = new Date(utc)
  const { sun, starAxes } = ephemeris(date)
  return { utc, i, date, sun, starAxes, states: planetStates(date, starAxes) }
})

describe('Parent-relative JPL Horizons vectors', () => {
  it.each(samples)(
    'matches ICRF positions and velocities at $utc',
    ({ i, sun, starAxes, states, date }) => {
      const refEarth = horizons.earth[i].slice(0, 3) as Vec3
      expect(norm(sub(orbitPath('earth', date, 8)[0], refEarth))).toBeLessThan(3000)
      for (const id of ids) {
        const { position, velocity, speed } = states[id]
        const jovian = planets[id].parent === 'jupiter'
        const parent = jovian ? states.jupiter.position : sun
        const relative = back(sub(position, parent), starAxes)
        const reference = horizons[id][i]
        const pos = reference.slice(0, 3) as Vec3
        const vel = reference.slice(3) as Vec3
        const err = norm(sub(relative, pos))
        const dv = norm(sub(velocity, vel))
        const angle = arcsec(relative, pos)
        if (process.env.ORBIT_PLANET_RESIDUALS)
          console.log(id, err.toFixed(2), angle.toFixed(2), (dv * 1000).toFixed(3))
        expect(err, id).toBeLessThan(jovian ? 650 : norm(pos) * 1e-4)
        expect(angle, id).toBeLessThan(jovian ? 95 : 20)
        expect(dv, id).toBeLessThan(0.01)
        expect(speed, id).toBeCloseTo(norm(velocity), 10)
        // Independent geocentric comparison also catches a reversed Earth subtraction.
        const relativeEarth = jovian
          ? sub(horizons.jupiter[i].slice(0, 3) as Vec3, refEarth)
          : sub(pos, refEarth)
        const expected = jovian ? (relativeEarth.map((v, k) => v + pos[k]) as Vec3) : relativeEarth
        expect(norm(sub(back(position, starAxes), expected)), id).toBeLessThan(
          (jovian ? 32000 : norm(pos) * 1e-4) + 3000,
        )
      }
    },
  )
})

describe('Reference frames and trajectories', () => {
  it('uses the J2000 ecliptic and orthonormal right-handed body frames', () => {
    expect(eclipticAxes[0]).toEqual([1, 0, 0])
    expect((Math.atan2(eclipticAxes[1][2], eclipticAxes[1][1]) * 180) / Math.PI).toBeCloseTo(23.43928, 4)
    for (const { states } of samples) {
      for (const id of ids) {
        const [x, y, z] = states[id].axes
        for (const v of [x, y, z]) expect(norm(v)).toBeCloseTo(1, 12)
        expect(dot(x, y)).toBeCloseTo(0, 12)
        const cross: Vec3 = [
          x[1] * y[2] - x[2] * y[1],
          x[2] * y[0] - x[0] * y[2],
          x[0] * y[1] - x[1] * y[0],
        ]
        expect(dot(cross, z)).toBeCloseTo(1, 12)
      }
    }
  })
  it('maps the Uranus pole to the IAU direction, including southern declination', () => {
    const { states, starAxes } = samples[0]
    const [x, y, z] = back(states.uranus.axes[2], starAxes)
    expect(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360).toBeCloseTo(257.311, 5)
    expect((Math.asin(z) * 180) / Math.PI).toBeCloseTo(-15.175, 5)
  })
  it('starts each sampled orbit at the current body and spans a sidereal revolution', () => {
    const { states, starAxes, sun, date } = samples[2]
    for (const id of ids) {
      const path = orbitPath(id, date, 32)
      expect(path).toHaveLength(33)
      const parent = planets[id].parent === 'sun' ? sun : states.jupiter.position
      const relative = back(sub(states[id].position, parent), starAxes)
      expect(norm(sub(relative, path[0])), id).toBeLessThan(0.001)
      expect(dot(unit(path[0]), unit(path[16])), id).toBeLessThan(-0.5)
      expect(dot(unit(path[0]), unit(path[32])), id).toBeGreaterThan(0.999)
    }
  })
  it('rejects invalid sampling counts and dates', () => {
    for (const count of [NaN, Infinity, -2, 0, 2.1, 20000])
      expect(() => orbitPath('mars', samples[0].date, count)).toThrow(RangeError)
    expect(() => planetStates(new Date(NaN), samples[0].starAxes)).toThrow(RangeError)
  })
})

// CSPICE N0067 / pck00011.tpc, columns of pxform(IAU_<name>, J2000, et).
// prettier-ignore
const spice: Record<PlanetId,Axes> = {
  mercury: [[0.6969827365822876, -0.5996589494507806, -0.39322284934862545], [0.7112507977153097, 0.6479263815493267, 0.2726054050119546], [0.09130918713689763, -0.46968132647145194, 0.8781014086701014]],
  venus: [[0.8946384405453813, -0.40505701349582146, -0.18854940073194115], [0.446399724646232, 0.8280161204569148, 0.339288358331447], [0.018690814168902045, -0.38770880836179883, 0.9215923900425705]],
  mars: [[0.8284984233720492, -0.14927072375721342, -0.5397301302493928], [0.33847556411674223, 0.9013186311151771, 0.2702943168113538], [0.4461217938701066, -0.4066238756315978, 0.797265557264615]],
  jupiter: [[0.9990808675409772, -0.042660341890264686, -0.004185133614822253], [0.04030445739804242, 0.9016695368831374, 0.4305433740876726], [-0.01459352004889741, -0.43031632723701524, 0.9025601850767784]],
  saturn: [[-0.40615130070066485, 0.9132328084378288, -0.03235673858586234], [-0.9097966475683423, -0.40080257046790274, 0.10783023499801632], [0.08550544434457792, 0.07323344249096547, 0.9936426328858674]],
  uranus: [[-0.6489348297361356, -0.06464861328623075, 0.7580924373422413], [-0.7307118202021443, 0.3305857076832428, -0.5973050524584892], [-0.2119995815377986, -0.9415591572895124, -0.2617680858165513]],
  neptune: [[-0.3722155133689022, -0.7681182230107032, -0.5210086439651498], [0.8553088660917939, -0.06588354486945501, -0.5139125432407776], [0.3604196931249654, -0.6369095336029397, 0.6815012038238756]],
  io: [[-0.7631821558537912, 0.587840693689407, 0.2683212921650395], [-0.6460213527590595, -0.6848026217531729, -0.33719694693062646], [-0.014470962846831404, -0.43068397704434963, 0.9023867813479693]],
  europa: [[-0.8018826657786458, 0.5474636703230775, 0.23930674875589583], [-0.5971462654693934, -0.7209251747185049, -0.3516862665687272], [-0.020013194639774086, -0.42491225227507595, 0.9050132871438036]],
  ganymede: [[-0.5671668702976989, -0.7389582862275823, -0.3636789689441883], [0.8234726143191003, -0.5166506203925331, -0.23444613435601114], [-0.014649051272332137, -0.4324497516054383, 0.9015390272379867]],
  callisto: [[0.5159524886512296, -0.777849589182462, -0.3588078121547491], [0.8565099802421626, 0.4618239224433698, 0.23045459076484157], [-0.013552977539014391, -0.42622609172561843, 0.904515138365374]],
}

it('reproduces the pole and prime meridian of each body from CSPICE at 2026-12-19 00:00 UTC', () => {
  const { states, starAxes } = samples[2]
  for (const id of ids) {
    const errors = states[id].axes.map((v, i) => arcsec(back(v, starAxes), spice[id][i]))
    if (process.env.ORBIT_PLANET_RESIDUALS) console.log(id, errors)
    expect(Math.max(...errors), id).toBeLessThan(0.1)
  }
})
