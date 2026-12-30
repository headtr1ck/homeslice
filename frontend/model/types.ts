// Homeslice house model.
//
// Plan coordinates are metres: x points east, y points south (north is up, as in a
// printed floor plan), z points up. Two shapes exist for every type: the short *input*
// form people and LLMs write, and the *expanded* form the renderer uses.

export type Vec2 = [number, number];
/** A coordinate is metres or the name of a grid axis (`grid.x` / `grid.y`). */
export type Coord = number | string;
export type Side = "north" | "south" | "east" | "west";
export type RoomKind = "room" | "outdoor" | "void";
export type OpeningType = "window" | "door" | "garage_door" | "opening";
export type OpeningStyle = "single" | "double" | "fixed" | "triple" | "split" | "split_single" | "top_hung" | "sliding" | "sliding_glass" | "lift_slide" | "glass" | "glass_double" | "entrance_strip" | "entrance_panes" | "entrance_sidelight" | "square" | "arch" | "triangle" | "hung" | "slider" | "round" | "dutch" | "barn" | "folding" | "sidelights" | "sliding_triple" | "pivot";
/** `open`: a boundary between two rooms that are open to each other (no wall is built). */
export type WallType = "exterior" | "party" | "interior" | "open";

// ----- input (short form) -----

/** A garden's terrain as the house draws it: heights at its corners and at points (plan coordinates); see RoomInput.ground. */
export interface Ground {
  corners: { at: Vec2; height: number }[];
  points: { at: Vec2; height: number; reach?: number }[];
}

export interface ShapeInput {
  /** [x, y, width, depth]; x/y may be grid names. */
  rect?: [Coord, Coord, number, number];
  polygon?: [Coord, Coord][];
  /**
   * Curved walls: edges bent into arcs, `bulge` metres off the straight line at their middle
   * (positive outwards, at most half the edge). Edges count from the first corner; a rect's
   * are 0 north, 1 east, 2 south, 3 west. A room's curve on the outside needs the same on the outline.
   */
  curves?: { edge: number; bulge: number }[];
}

/**
 * What there is to know about a piece, a room or a door/window, for the people in the house
 * (the house book): where exactly it is and how to handle it, photos, links, facts and
 * tasks. Maintenance is one use; guest info, inventory and warranty, safety are others.
 */
export interface InfoInput {
  /** Pieces and doors/windows: a name of their own, e.g. "Main water shutoff" (rooms have `name`). */
  name?: string;
  /**
   * A note: where exactly, what to do, e.g. "Behind the boiler; turn the yellow handles across
   * the pipe to close." Markdown (bold, lists, links, pictures from Home Assistant's www
   * folder: `![valve](/local/valve.jpg)`; pictures on other sites show as links).
   */
  note?: string;
  /**
   * More notes, each shown on its own occasion: while an entity is on (`when`, e.g. a leak
   * sensor: how to close the valve), in a season or on days of the year (`during`), or
   * always; with a `title` ("For the plumber") and `private` per note.
   */
  notes?: NoteInput[];
  /** Pictures uploaded in the editor, by file name (.jpg, .png or .webp). */
  photos?: string[];
  /** Links, e.g. the manual: `url` (https://…) and an optional `title`. */
  links?: { title?: string; url: string }[];
  /** Facts as name: value, e.g. {model: X200, serial: "A1B2", installed: "2019-04"}. */
  facts?: Record<string, string | number | boolean>;
  /** Things to do now and then, or once. */
  tasks?: TaskInput[];
  /**
   * Only for admins (alarm codes and the like): Home Assistant sends it to no one else, not
   * to the card, the API or their assistants. By default everyone in the house sees it.
   */
  private?: boolean;
}

/** A note in a piece's, room's or door's info, shown on its occasion (see InfoInput.notes). */
export interface NoteInput {
  /** A heading, e.g. "For the plumber". */
  title?: string;
  /** The note: Markdown, like InfoInput.note. */
  text: string;
  /** Only while this entity is on (or open, home, playing…), like a piece's `visible_when`. */
  when?: string;
  /** Only during a season or on days of the year, like a piece's `visible_during`. */
  during?: string;
  /** Only for admins: Home Assistant sends it to no one else. */
  private?: boolean;
}

/** A task in a piece's, room's or door's info: either `every` (how often) or `date` (once). */
export interface TaskInput {
  /** What to do, e.g. "Winterize the spigots". */
  task: string;
  /** How, in short, e.g. "Close the valve, then open the spigot to drain." (Markdown, like `note`). */
  steps?: string;
  /** How often: 1y, 6mo, 2w, 10d, or a day of the year like "11-01" (every 1 November). */
  every?: string;
  /** Once, on this day: "2027-05-01" (e.g. when a warranty ends). */
  date?: string;
}

/** What an area's sensors measure that the card shows for a room. */
export const ROOM_READINGS = ["temperature", "humidity", "carbon_dioxide", "pm25", "volatile_organic_compounds", "illuminance"] as const;
export type RoomReading = (typeof ROOM_READINGS)[number];

/**
 * Which sensor measures the room, per reading (`temperature: sensor.…`). Default: the one chosen
 * in the area's settings in Home Assistant, else the area's first. `none`: nothing measures the
 * room (the area's only thermometer is a washing machine's).
 */
export interface RoomInput extends ShapeInput, Partial<Record<RoomReading, string>> {
  id: string;
  area_id?: string;
  name?: string;
  /** What its label on cards says instead of the area's name ("Bathroom"), or an icon (mdi:shower); panels and lists keep the full one. */
  display_name?: string;
  /**
   * The room this one is a part of: its id, or `level/room` on another floor (a garden in two
   * pieces, a staircase over several floors). Each part keeps its shape, finishes and pieces; on
   * cards they are one room, with the main room's name and, unless it has one, its area.
   */
  part_of?: string;
  kind?: RoomKind;
  /** The floor's finish: wood, oak_herringbone, tile_white, concrete…, polyhaven:<texture> or photo:<file>@<metres wide> (see model/finishes.ts). */
  floor?: string;
  /** The finish of the room's inside walls: paint_white, acoustic_oak, brick_red… (default plain white). */
  wall?: string;
  /** One side's wall in another finish (an accent wall), e.g. {north: acoustic_oak}. */
  wall_sides?: Partial<Record<Side, string>>;
  /**
   * Windows in the roof over this room (on the floor under the roof): `at` where they are on
   * the plan, like lights; they sit in the slope above, with a shutter (`cover`) and a contact.
   */
  roof_windows?: { at: [number, number]; width?: number; height?: number; cover?: string; contact?: string }[];
  /** Cover entity of an awning over this (outdoor) area, mounted on the house wall. */
  awning?: string;
  /** An outdoor area as a balcony or roof terrace: a solid floor and a railing on its free edges (`glass`, `metal` or `wood`). */
  railing?: "glass" | "metal" | "wood";
  /**
   * A garden's terrain (an outdoor room outside the house): the ground's height in metres above
   * (+) or below (−) the house's ground at each of its corners (`corners`, in the room's corner
   * order: a rect's north-west, north-east, south-east, south-west; default 0) and at points
   * inside it (`points`, `at` from the room's north-west corner like furniture). The ground
   * passes through them all, straight along the edges between corners and smooth between; a
   * point with `reach` (metres) lifts the ground only that far around it (a mound, a hollow).
   * Two corners lowered make an even slope. Everything in the garden stands on it.
   */
  ground?: { corners?: number[]; points?: { at: [number, number]; height: number; reach?: number }[] };
  /** On a room of a building standing on its own (a shed, a garage, a carport): that building's roof and walls. */
  building?: BuildingInput;
  /**
   * The room's own floor height: metres above (+) or below (−) its floor's, −3 to 2 (a sunken
   * living room −0.4, a garage three steps down). What stands in it, its doors and windows go
   * with it, a door to a room on another height starts at the higher floor; the ceiling stays.
   */
  floor_level?: number;
  /**
   * Underfloor heating: the entity that says it heats (a climate entity, a valve, a switch
   * or binary sensor). Its loops glow in the floor while it does.
   */
  underfloor?: string;
  /**
   * Lights in this room. The area's lights are included automatically and placed
   * evenly; list a light to place it (`at`), hide it, or add one from another area.
   */
  lights?: LightInput[];
  /** Cameras in this room: where they hang and what they see. */
  cameras?: CameraInput[];
  /** Devices nobody sees, where they are: a relay behind a switch, a plug behind the sofa. */
  devices?: DeviceInput[];
  furniture?: FurnitureInput[];
  /** What there is to know about the room: paint colours, where the key is (see InfoInput). */
  info?: InfoInput;
}

export interface BuildingInput {
  /** `shed` (default), `gable`, `hip` or `flat`. */
  roof?: "shed" | "gable" | "hip" | "flat";
  /** Degrees (default 8 for a shed roof, 0 for a flat one, 30 otherwise). */
  pitch?: number;
  /** The roof's covering (default: the house's). */
  roof_finish?: string;
  /** Outside walls' thickness in metres (default: the house's), e.g. 0.12 for timber. */
  thickness?: number;
  /** The outside walls' finish (default: the house's facade), e.g. wood_cladding. */
  facade?: string;
  /** No walls: a roof on posts (a carport). */
  open?: boolean;
}

/** A building standing on its own, as drawn: its roof and walls. */
export interface Building {
  roof: "shed" | "gable" | "hip" | "flat";
  pitch: number;
  finish?: string;
  thickness?: number;
  facade?: string;
  open: boolean;
}

export type FurnitureType =
  | "sofa"
  | "sofa_corner"
  | "armchair"
  | "coffee_table"
  | "tv"
  | "shelf"
  | "rug"
  | "floor_lamp"
  | "plant"
  | "table"
  | "chair"
  | "kitchen"
  | "kitchen_upper"
  | "fridge"
  | "bed"
  | "bed_single"
  | "nightstand"
  | "wardrobe"
  | "desk"
  | "bathtub"
  | "shower"
  | "toilet"
  | "sink"
  | "mirror"
  | "washer"
  | "dryer"
  | "wall_lamp"
  | "ceiling_lamp"
  | "ceiling_fan"
  | "tree"
  | "tree_small"
  | "pine"
  | "bush"
  | "hedge"
  | "flower_bed"
  | "fence"
  | "garden_path"
  | "water"
  | "bench"
  | "car"
  | "side_table"
  | "table_lamp"
  | "stool"
  /** Anything else: a model from a library or an uploaded one. */
  | "item";

/** `wall`: hangs on a wall (its back against it); `ceiling`: hangs from the ceiling. */
export type FurnitureMount = "floor" | "wall" | "ceiling";

/** A piece of furniture: simple shapes, or a detailed model if the card asks for one. */
export interface FurnitureInput {
  type: FurnitureType;
  /** Centre, metres from the room's north-west corner (with `line`: its handle, e.g. the line's middle). */
  at: [number, number];
  /**
   * Hedges, fences, paths and streams (type water): laid along a line instead of standing at `at`,
   * its points (two or more, at least 0.2 m apart) from the room's north-west corner like `at`. The
   * piece follows it stretch by stretch (a stream in one piece); its size's depth is its thickness
   * (a hedge's, a path's, a stream's width).
   */
  line?: [number, number][];
  /**
   * Ponds (type water), flower beds and paths (a terrace, a gravel garden): the shape they fill,
   * its corners (three or more, at least 0.2 m apart) from the room's north-west corner like `at`,
   * instead of a rectangle of `size`. `at` stays its handle (the editor keeps it in the middle).
   */
  area?: [number, number][];
  /** With `line` or `area`: its corners rounded into curves (a winding path, a kidney-shaped pond). */
  smooth?: boolean;
  /** Degrees clockwise (0: the back is to the north, e.g. a sofa facing south). */
  rotation?: number;
  /** Width and depth in metres (default by type). */
  size?: [number, number];
  /** Default by type (upper kitchen cabinets and mirrors hang on a wall, ceiling lamps from the ceiling). */
  mount?: FurnitureMount;
  /** Wall pieces: metres from the floor to the piece's bottom (default by type). */
  elevation?: number;
  /** Height in metres (default by type, or the model's own). */
  height?: number;
  /** Flipped left to right, e.g. a corner sofa with its long side on the other end. */
  mirror?: boolean;
  /**
   * Which model shows the piece: `modern:<kind>` (a built-in piece, drawn by Homeslice to
   * the piece's size), `polyhaven:<id>` (downloaded from Poly Haven into Home Assistant),
   * `custom:<id>` (an uploaded .glb) or `builtin` (the simple shapes). Default: the card's
   * furniture style (detailed: the type's default piece). `kenney:<name>` from older
   * houses shows the type's default piece.
   */
  model?: string;
  /** Modern pieces: the finish, the main colour or material (e.g. oak, white, grey; see model/modern.ts), or a texture: polyhaven:<id>, photo:<file>@<metres wide>. */
  finish?: string;
  /** Modern pieces with a second colour: legs, frame, shade or base (e.g. black, brass, oak). */
  accent?: string;
  /**
   * Modern pieces: choices the piece offers (see model/modern.ts options), e.g.
   * `{handle: knob}` (bar, knob, handleless or push to open). A tree's own measures too, as
   * numbers: age (0 young – 100 old, not years), trunk (its thickness, metres), crown_from (metres from the
   * ground to its crown); `crown: fill` makes the crown exactly as wide as `size`.
   */
  options?: Record<string, string | number>;
  /**
   * The entity this piece is, e.g. a floor lamp's light (it then glows where the piece
   * stands) or a TV's media player (shown in the room's popup).
   */
  entity?: string;
  /** Readings in a note above the piece, e.g. a car's charge and range: entity ids. */
  readings?: string[];
  /** Only shown while this entity is on (or home, open…): seasonal decoration, a guest bed. */
  visible_when?: string;
  /**
   * Only shown during a season: a festival or season by name (christmas, easter, halloween,
   * lunar_new_year, ramadan, diwali, hanukkah, winter…; see model/seasons.ts) or days of the
   * year as "MM-DD/MM-DD" (e.g. "12-01/01-06", may run over New Year). With `visible_when`
   * too, both must hold.
   */
  visible_during?: string;
  /**
   * A picture frame's own picture: a photo uploaded in the editor (its file name, as the house
   * book's photos), e.g. holiday.jpg. Shown filling the frame; `options.frame` says how it is
   * framed (glass, canvas, painting, acrylic, poster).
   */
  picture?: string;
  /**
   * Light tiles (modern:light_tiles) as they hang on the wall: [column, row] of each in the lattice of
   * `options.shape` (model/tiles.ts), e.g. [[0, 0], [1, 0], [1, 1]]; default: a figure of a few.
   */
  tiles?: [number, number][];
  /** What a neon sign says (modern:neon_sign with `options.sign: text`), at most 40 characters. */
  text?: string;
  /** What there is to know about the piece: its name, a note, links, facts, tasks (see InfoInput). */
  info?: InfoInput;
}

/**
 * What a light looks like: `lamp` (a pool of light under it, default), `spot` (ceiling
 * downlights: a cone and a bright spot each), `strip` (an LED strip from `at` to `to`) or
 * `indirect` (light washing the room's walls from the ceiling down).
 */
export type LightType = "lamp" | "spot" | "strip" | "indirect";

/** A camera on a wall or the ceiling, with the part of the room it sees. */
export interface CameraInput {
  entity: string;
  /** Metres east and south of the room's north-west corner, like lights. */
  at: [number, number];
  /** Where it looks, in degrees clockwise from the plan's top (0 up, 90 right). Default 180. */
  direction?: number;
  /** Field of view in degrees (default 90). */
  fov?: number;
  /** How far it sees, in metres (default 5). */
  range?: number;
  /** Metres above the floor (default 2.3). */
  height?: number;
  /** A motion sensor: the view turns red while it is on (default: the camera's own motion, if any). */
  motion?: string;
}

/** A device that isn't drawn (one to see is a piece of furniture): the signal map shows it where it is. */
export interface DeviceInput {
  /** Any entity of the device. */
  entity: string;
  /** Metres east and south of the room's north-west corner, like lights. */
  at: [number, number];
}

export interface LightInput {
  entity: string;
  /** Strips: laid along these points instead of from `at` to `to` (along a path, round a kitchen island), positions like `at`. */
  line?: [number, number][];
  /** Strips along a line: its corners rounded into curves. */
  smooth?: boolean;
  /** Metres east and south of the room's north-west corner (its bounding box). */
  at?: [number, number];
  /** Leave this light out of the house view. */
  hidden?: boolean;
  /** How it looks (default `lamp`). */
  type?: LightType;
  /** Spots: more downlights on the same light (a row on one switch), positions like `at`. */
  spots?: [number, number][];
  /** Strips: the other end, like `at`. */
  to?: [number, number];
  /** Strips: metres above the floor (default under the ceiling). */
  height?: number;
  /** A lamp group: its button also switches and dims these lights (their own buttons go). */
  with?: string[];
}

/**
 * Walls are generated from the room boundaries; these entries change them. Either a
 * boundary between two rooms (optionally only one side of the first room), or a
 * free-standing wall along a line.
 */
export interface WallInput {
  /** The boundary between these two rooms. */
  between?: [string, string];
  /** Only the boundary on this side of the first room. */
  side?: Side;
  /** Only the piece of the boundary lying on this line (its two ends, metres): one wall of several. */
  along?: [[number, number], [number, number]];
  /** A free-standing wall (not on a room boundary). */
  line?: [[Coord, Coord], [Coord, Coord]];
  /**
   * `open`: no wall there (default for `between`); `wall`: build one (default for `line`;
   * with `between`, used to give that wall its own `thickness`).
   */
  type?: "open" | "wall" | "railing";
  /** Metres (default: the house's interior wall thickness). */
  thickness?: number;
  /** A `railing` line (a gallery, a stair's edge): `glass`, `metal` (default) or `wood`, a metre high. */
  railing?: "glass" | "metal" | "wood";
}

export interface OpeningInput {
  id?: string;
  room: string;
  side: Side;
  /** Metres from the room's west end (north/south sides) or north end (east/west sides). */
  at: number;
  width: number;
  type?: OpeningType;
  sill?: number;
  height?: number;
  /**
   * The kind: windows single, double, triple, fixed, split (a double window over a fixed pane) or
   * split_single (a single window over a fixed pane), triangle (a fixed pane under a gable, see tip);
   * doors single, double, sliding, sliding_glass, glass or glass_double (glass doors),
   * entrance_strip, entrance_panes or entrance_sidelight (white entrance doors with
   * frosted glass) (default:
   * double when wider than 1.3 m for windows, 1.4 m for doors, else single); openings
   * square (default), arch or round (a moon gate). Also windows hung (a sash that slides up), slider and
   * round; doors dutch (two halves), barn (hung on a rail), folding, sidelights,
   * sliding_triple (three leaves on three tracks) and pivot (turns about a point inside its leaf).
   */
  style?: OpeningStyle;
  /**
   * What the glazing bars or the leaf look like (model/opening-design.ts): a window's or glass door's slim, bands, fluted, cross,
   * grid, craftsman, prairie, diamond, shoji, koshi, hanok, lattice, ice, jali; a door's flush, bar, grooves, lites, slats, slim, bands, fluted, panels_6, panels_4,
   * shaker, craftsman, half_glass, boards, braced, louvers, grid, fusuma, shoji, hanok, lattice, studded,
   * carved; a garage door's raised, carriage, glass, slats, boards.
   */
  design?: string;
  /** What frame and leaf are painted in: white, black, oak, red… (default: the design's own). */
  color?: string;
  /** A round top (`arch`), a fan of glass over the leaf (`fanlight`), or a pane over it (`transom`). */
  head?: "arch" | "fanlight" | "transom";
  /** Louvred shutters folded open beside a window, in this colour. */
  shutters?: string;
  /** Doors and windows that open: the side of the hinges, seen from the room (default left). */
  hinge?: "left" | "right";
  /** Into the room (default) or out of it. */
  swing?: "in" | "out";
  /** Windows over a fixed pane (split, split_single): metres from the sill to the bar (default half). */
  split?: number;
  /** Triangle windows (in a gable): where the tip is, 0 over the left end … 1 over the right (default 0.5, the middle). */
  tip?: number;
  /** The outside cover (shutter, blind or awning): a cover entity, drawn as it opens and closes. */
  cover?: string;
  /** How the outside cover looks: a `roller` shutter (default) or `venetian` slats (an external venetian blind) that turn with its tilt. */
  cover_style?: CoverStyle;
  /**
   * Whether it is open: a contact (binary_sensor), a sensor reporting `open`, `tilted` or
   * `closed`, or a motorised window's cover (device class window; opened, closed and tilted from the card).
   */
  contact?: string;
  /** Whether the window is tilted (a binary_sensor, on while tilted), besides its `contact`: tilted shows tilted in at the top, open swung open. */
  tilt?: string;
  /** A smart lock on the door: shown on it, a tap locks or unlocks. */
  lock?: string;
  /** An inside blind (a cover entity), besides the outside `cover`. */
  blind?: string;
  /** How the inside blind looks: a fabric `roller` (default) or `venetian` slats that turn with the tilt. */
  blind_style?: BlindStyle;
  /** What there is to know about the door or window: where the spare key is, its warranty (see InfoInput). */
  info?: InfoInput;
}

export type BlindStyle = "roller" | "venetian";

/** An outside cover: a `roller` shutter, or `venetian` slats (an external venetian blind, a raffstore). */
export type CoverStyle = "roller" | "venetian";

export interface LevelInput {
  id: string;
  /**
   * `floor` (default) or `roof`: the roof as a level of its own on top (not a Home
   * Assistant floor, no rooms), made of roof parts.
   */
  kind?: "floor" | "roof";
  /** A roof level's parts: one roof each over its own rectangle or polygon. */
  roofs?: RoofPartInput[];
  floor_id?: string;
  /**
   * More Home Assistant floors whose areas are on this level, e.g. an "Outside" floor
   * with the garden and terrace on the ground level.
   */
  include_floors?: string[];
  name?: string;
  /** What its button on cards says instead of the floor's name ("G"), or an icon (mdi:home-floor-g); the tooltip and lists keep the full one. */
  display_name?: string;
  height?: number;
  slab?: number;
  /**
   * A split level: its floor this many metres up (a garage half a storey lower, a
   * mezzanine). It sits exactly there; the other floors stack as if it weren't there.
   */
  elevation?: number;
  /** This level's own outline (an overhang), or `auto`: the outer edge of its rooms. */
  outline?: ShapeInput | "auto";
  party_walls?: Side[];
  rooms: RoomInput[];
  openings?: OpeningInput[];
  walls?: WallInput[];
}

/**
 * A window or door defined once on the house outline and repeated on several levels
 * (stacked façade windows). On each level it belongs to whichever room lies behind it.
 */
export interface FacadeOpeningInput {
  id?: string;
  side: Side;
  /**
   * Metres from the house outline's west end (north/south façades) or north end
   * (east/west), the same on every level even where a level's own outline differs.
   */
  at: number;
  width: number;
  levels: string[];
  type?: OpeningType;
  sill?: number;
  height?: number;
  /**
   * The kind: windows single, double, triple, fixed, split (a double window over a fixed pane) or
   * split_single (a single window over a fixed pane), triangle (a fixed pane under a gable, see tip);
   * doors single, double, sliding, sliding_glass, glass or glass_double (glass doors),
   * entrance_strip, entrance_panes or entrance_sidelight (white entrance doors with
   * frosted glass) (default:
   * double when wider than 1.3 m for windows, 1.4 m for doors, else single); openings
   * square (default), arch or round (a moon gate). Also windows hung (a sash that slides up), slider and
   * round; doors dutch (two halves), barn (hung on a rail), folding, sidelights,
   * sliding_triple (three leaves on three tracks) and pivot (turns about a point inside its leaf).
   */
  style?: OpeningStyle;
  /**
   * What the glazing bars or the leaf look like (model/opening-design.ts): a window's or glass door's slim, bands, fluted, cross,
   * grid, craftsman, prairie, diamond, shoji, koshi, hanok, lattice, ice, jali; a door's flush, bar, grooves, lites, slats, slim, bands, fluted, panels_6, panels_4,
   * shaker, craftsman, half_glass, boards, braced, louvers, grid, fusuma, shoji, hanok, lattice, studded,
   * carved; a garage door's raised, carriage, glass, slats, boards.
   */
  design?: string;
  /** What frame and leaf are painted in: white, black, oak, red… (default: the design's own). */
  color?: string;
  /** A round top (`arch`), a fan of glass over the leaf (`fanlight`), or a pane over it (`transom`). */
  head?: "arch" | "fanlight" | "transom";
  /** Louvred shutters folded open beside a window, in this colour. */
  shutters?: string;
  /** Doors and windows that open: the side of the hinges, seen from the room (default left). */
  hinge?: "left" | "right";
  /** Into the room (default) or out of it. */
  swing?: "in" | "out";
  /** Windows over a fixed pane (split, split_single): metres from the sill to the bar (default half). */
  split?: number;
  /** Triangle windows (in a gable): where the tip is, 0 over the left end … 1 over the right (default 0.5, the middle). */
  tip?: number;
  /** Cover per level id. */
  covers?: Record<string, string>;
  /** How the outside covers look (see OpeningInput.cover_style). */
  cover_style?: CoverStyle;
  /** Contact sensor per level id. */
  contacts?: Record<string, string>;
  /** Tilt sensor per level id (see OpeningInput.tilt). */
  tilts?: Record<string, string>;
  /** Smart lock per level id. */
  locks?: Record<string, string>;
  /** Inside blind per level id, and how they look. */
  blinds?: Record<string, string>;
  blind_style?: BlindStyle;
  /** What there is to know about it, the same on every level (see InfoInput). */
  info?: InfoInput;
}

/** `straight`: in flights (they turn by `turns`); `spiral`; `curved`. `l_turn`, `u_turn`: older names for 1 and 2 turns. */
export type StairShape = "straight" | "u_turn" | "l_turn" | "spiral" | "curved";

export interface VerticalInput extends ShapeInput {
  id: string;
  kind?: "stairs" | "shaft";
  from: string;
  /**
   * The level it leads to; `from`'s own: steps between two floor heights of it (`floor_level`,
   * or down to the garden), standing on the lower one against the edge of the higher one, or
   * under a door to it. How high they climb follows the floors.
   */
  to: string;
  /** How many steps (default: by the height, about 17–19 cm each; the last one is the upper floor). */
  steps?: number;
  /**
   * `straight` (default); `u_turn`: two flights side by side, joined by winders; `l_turn`:
   * two flights at a right angle with a landing; `spiral`: round a post.
   */
  shape?: StairShape;
  /** A handrail on the open side (none by default). */
  railing?: "glass" | "metal" | "wood";
  /** `open` (default): floating treads on a steel carrier, gaps between; `solid`: closed steps down to the floor. */
  treads?: "open" | "solid";
  /**
   * Flights: how many quarter turns: 0 straight (default), 1 an L, 2 a U, 3 round a well
   * (four flights, for tall storeys). The flights turn away from the `start` side.
   */
  turns?: 0 | 1 | 2 | 3;
  /** How each turn goes: `landing` (flat, default) or `winders` (steps turning round). */
  turn?: "landing" | "winders";
  /** Open steps in flights: what carries them: `sides` (a stringer each side), `centre` (one under the middle) or `none` (floating, fixed in the wall). Default: a steel carrier under each step. */
  stringers?: "sides" | "centre" | "none";
  /** The steps' finish, like a floor's: wood (default), concrete, tile_white, carpet… */
  finish?: string;
  /** Compass direction the first flight climbs towards (default: along the longer side; steps within a level: to the higher floor). */
  up?: Side;
  /** u_turn, l_turn: the side of the stairwell the first flight runs along (spiral: turns away from it). */
  start?: Side;
  /**
   * Metres of floor at the start of the stairwell before the first step, e.g. where the
   * stair up begins further in than the one arriving from below (default 0).
   */
  entry?: number;
}

/**
 * Something that makes, stores or uses power, for the energy overlay. Entities default to
 * Home Assistant's energy settings (solar, battery, grid); devices name their power sensor.
 */
export interface EnergyInput {
  kind: EnergyKind;
  /** For `to` (default: from the name or kind, e.g. `battery`). */
  id?: string;
  /**
   * The item its flow line goes to (an id). Default: the hub, i.e. the inverter, else
   * the battery, else the grid.
   */
  to?: string;
  /** Level and plan position (metres); solar panels go on the roof instead. */
  level?: string;
  at?: [number, number];
  /** Power sensor (W or kW); positive = producing for solar, discharging for a battery, importing for the grid. */
  power?: string;
  /** Battery charge sensor (%). */
  soc?: string;
  name?: string;
  /** Solar: the roof side the panels are on (default south). */
  roof?: Side;
  /**
   * More readings in its callout, after the power: a heat pump's COP, hot water and flow
   * temperature, a battery's temperature… Entity ids, or {entity, name} for a short name.
   */
  details?: (string | { entity: string; name?: string })[];
}

export type EnergyKind = "solar" | "battery" | "grid" | "inverter" | "device";

export interface RoofInput {
  /** `gable` (default), `hip` (sloping on all four sides), `shed` (one slope, high side at `high`) or `flat`. */
  shape?: "gable" | "hip" | "shed" | "flat";
  /** A shed roof: the side that is high (default the south or east side of the ridge's direction). */
  high?: Side;
  /** Direction of the ridge (default along the longer side). */
  ridge?: "east_west" | "north_south";
  /** Degrees (default 35). */
  pitch?: number;
  /** Metres past the walls (default 0.3). */
  overhang?: number;
  /** Dormers on the slopes: `side` (the slope's side), `at` (metres along the ridge from its west or north end, the dormer's middle), `width`, `shape`. */
  dormers?: DormerInput[];
  /** The covering: roof_clay (default), roof_concrete, roof_slate, roof_shingles, roof_metal, roof_green… or polyhaven:<texture>. */
  finish?: string;
  /** Windows in the slopes, optionally with an outside roller shutter (`cover`) and a contact. */
  windows?: RoofWindowInput[];
}

/**
 * One roof over part of the house (a roof level's `roofs`): its own shape, ridge
 * direction, pitch, covering, dormers, windows and solar panels.
 */
export interface RoofPartInput extends ShapeInput {
  id?: string;
  /** `gable` (default), `hip`, `shed` or `flat`. */
  shape?: "gable" | "hip" | "shed" | "flat";
  /** The ridge: `left_right` (default), `up_down`, or degrees from left–right (clockwise). */
  ridge?: "left_right" | "up_down" | number;
  /** Degrees (default 35). */
  pitch?: number;
  /** Metres past the walls (default 0.3). */
  overhang?: number;
  /** Where the roof starts, in metres from the roof level's floor (the top of the floor below); negative when it starts lower, e.g. on the floor below that. */
  offset?: number;
  /** A shed roof's high side. */
  high?: Side;
  /** The covering (see RoofInput.finish). */
  finish?: string;
  dormers?: DormerInput[];
  windows?: RoofWindowInput[];

  /** Pieces on it, e.g. solar panels (`modern:solar_panel`): `at` from its north-west corner; they lie on the slope (or stand tilted on a flat roof). */
  furniture?: FurnitureInput[];
}

export interface RoofWindowInput {
  /** The slope's side. */
  side: Side;
  /** Metres along the ridge from its west or north end (the window's middle). */
  at: number;
  /** Metres up the slope from the eave (default 1.2). */
  up?: number;
  /** Metres (default 0.78 × 1.18). */
  width?: number;
  height?: number;
  /** An outside roller shutter. */
  cover?: string;
  /** Open (tilted) while on. */
  contact?: string;
}

export interface DormerInput {
  side: Side;
  at: number;
  /** Metres (default 1.6). */
  width?: number;
  /** `gable` (a little pitched roof, default) or `shed` (a flat, slightly sloping one). */
  shape?: "gable" | "shed";
}

/** A part of a house's own piece: a shape, where it stands in the piece and its finish. */
export interface PiecePartInput {
  shape: "box" | "cylinder" | "taper" | "sphere";
  /** Width, depth and height in metres (a cylinder's width and depth are its diameters). */
  size: [number, number, number];
  /** Its bottom centre: metres right, towards the front and up from the piece's bottom centre (default 0, 0, 0). */
  at?: [number, number, number];
  /** A taper's top as a part of its bottom (0 a cone, default 0.6). */
  top?: number;
  /** Degrees it is turned (clockwise from above). */
  rotate?: number;
  /** A finish name (oak, white, black…) or a colour like "#c9a47c"; default: the piece's finish. */
  finish?: string;
  /** Lights up with the light the piece is linked to (a lampshade, a bulb). */
  glow?: boolean;
}

/** A piece the house brings itself, built from simple shapes: furniture uses it as model `piece:<id>`. */
export interface PieceInput {
  id: string;
  name?: string;
  /** Width, depth and height in metres: placed pieces stretch the parts to their own size. */
  size: [number, number, number];
  parts: PiecePartInput[];
}

export interface HouseInput {
  /** 2 (1: an older file, its outline on the walls' outer face; read as 2). */
  schema: 1 | 2;
  id: string;
  name?: string;
  /** What the button for the whole house says on cards instead of "All floors" ("All"), or an icon (mdi:home). */
  display_name?: string;
  /** The house's own pieces (see PieceInput). */
  pieces?: PieceInput[];
  /**
   * The outer face of the exterior walls, shared by every level without its own; or `auto`:
   * each level's is the outer edge of its rooms (balconies and gardens left out), and the
   * house's (façades, roof) the lowest level's.
   */
  outline?: ShapeInput | "auto";
  grid?: { x?: Record<string, number>; y?: Record<string, number> };
  walls?: Partial<WallThickness>;
  party_walls?: Side[];
  /** The outside of the exterior walls: render_white, brick_red, wood_cladding… (default plain). */
  facade?: string;
  /**
   * Covers that report their position the other way round (open when a blind is down,
   * or when an awning is rolled up). Without them: blinds are open when rolled up,
   * awnings when extended, as in Home Assistant.
   */
  inverted_covers?: string[];
  /**
   * Which way the plan's "north" really faces: degrees east of true north (e.g. 23 for a
   * house turned a little clockwise). Used for the real sun's light; default 0.
   */
  north?: number;
  /** The weather at the house (`weather.home`): cards can show it (their `weather: true`). */
  weather?: string;
  /** A sensor of how deep the snow lies there: cards can lay it on the house (their `snow_depth: true`). */
  snow_depth?: string;
  /** House-wide defaults per opening type, e.g. floor-to-ceiling windows. */
  opening_defaults?: Partial<Record<OpeningType, { sill?: number; height?: number }>>;
  facade_openings?: FacadeOpeningInput[];
  vertical?: VerticalInput[];
  /** Bottom to top. */
  levels: LevelInput[];
  roof?: RoofInput;
  energy?: EnergyInput[];
  robots?: RobotInput[];
  /** Cuts through the house, like an architect's section: the card shows what is behind the line, looking `look`. */
  sections?: SectionInput[];
}

export interface SectionInput {
  id: string;
  name?: string;
  /**
   * Where the house is cut: points (metres) running across the view. Two make a straight
   * cut; more make a stepped one (stretches across, joined by steps straight back or forth),
   * which catches rooms that are not in one line. It keeps going one way across.
   */
  line: [number, number][];
  /** The way one looks at the cut: what lies beyond the line in this direction stays. */
  look: Side;
  /** How far beyond the line it looks (metres); what lies further back is drawn faded. Default: all the way. */
  depth?: number;
}

export interface Section {
  id: string;
  name: string;
  /** The line's points, as given. */
  line: Vec2[];
  look: Side;
  depth?: number;
}

/**
 * A robot vacuum or lawn mower: its dock on the plan and, if Home Assistant knows where
 * it is, its live position.
 */
export interface RobotInput {
  /** `vacuum.*` or `lawn_mower.*`. */
  entity: string;
  name?: string;
  level: string;
  /** The dock, plan metres. */
  dock: [number, number];
  position?: RobotPositionInput;
  /**
   * The robot's map picture laid on its floor on the card while it is out, the cleaned area
   * growing live: the `image.*` entity, its size in pixels and where it lies (the editor sets
   * this from a floor's backdrop: `origin` the picture's top-left corner in plan metres,
   * `scale` metres a pixel, `rotation` degrees).
   */
  map?: { entity: string; size: [number, number]; origin: [number, number]; scale: number; rotation?: number };
}

export interface RobotPositionInput {
  /** The entity that has the position (default: the robot's). */
  entity?: string;
  /**
   * The attribute with the position, `{x, y}` or `[x, y]` in the robot's map units.
   * Without it, the entity's `latitude` and `longitude` are used (GPS mowers).
   */
  attribute?: string;
  /**
   * A service that answers with the position (`{x, y}` per robot), asked every few seconds
   * while the robot is out, e.g. `roborock.get_vacuum_current_position`.
   */
  service?: string;
  /**
   * Calibration: where the robot was by its own reckoning (map units, or [latitude,
   * longitude]) and where that is on the plan. Two points; a third for mirrored maps.
   */
  points?: [[number, number], [number, number]][];
}

// ----- expanded -----

export interface WallThickness {
  exterior: number;
  interior: number;
  party: number;
}

export interface Room {
  id: string;
  areaId?: string;
  name?: string;
  /** The name on its label (default: its full one). */
  displayName?: string;
  /** The room it is a part of (`level/room`); without an area of its own it has that room's. */
  partOf?: string;
  /** A part in its main room's area: the area's lights without a place are in the main room. */
  sharesArea?: true;
  /** The sensors that measure it, where the house says so; null: nothing does. */
  sensors?: Partial<Record<RoomReading, string | null>>;
  kind: RoomKind;
  floor: string;
  /** Positive shoelace area in plan coordinates (see geometry.signedArea). */
  polygon: Vec2[];
  awning?: string;
  /** A garden's terrain: its corners' heights (at their plan positions) and its points (`at` in plan coordinates); see RoomInput.ground. */
  ground?: Ground;
  railing?: "glass" | "metal" | "wood";
  /** Its floor above (+) or below (−) the level's, when it isn't on it. */
  floorLevel?: number;
  /** Windows in the roof above it, `at` in plan coordinates. */
  roofWindows?: { at: Vec2; width: number; height: number; cover?: string; contact?: string }[];
  underfloor?: string;
  wall?: string;
  wallSides?: Partial<Record<Side, string>>;
  info?: InfoInput;
  /** As in the input, with `at` in plan coordinates. */
  /** `piece`: the light of a piece of furniture (placed where the piece is). */
  /** `spots` and `to` in plan coordinates too. */
  lights: { entity: string; at?: Vec2; hidden: boolean; piece?: boolean; type: LightType; spots: Vec2[]; to?: Vec2; line?: Vec2[]; smooth?: boolean; height?: number; with?: string[] }[];
  /** `at` in plan coordinates; defaults filled in. */
  cameras: { entity: string; at: Vec2; direction: number; fov: number; range: number; height: number; motion?: string }[];
  devices: { entity: string; at: Vec2 }[];
  /** `elevation`: bottom above the floor in metres (ceiling pieces: null, they hang from the ceiling). */
  furniture: { type: FurnitureType; at: Vec2; line?: Vec2[]; area?: Vec2[]; smooth?: boolean; tiles?: [number, number][]; text?: string; rotation: number; size: [number, number]; height: number; mount: FurnitureMount; elevation: number | null; mirror: boolean; entity?: string; model?: string; finish?: string; accent?: string; options?: Record<string, string>; readings?: string[]; visibleWhen?: string; visibleDuring?: string; picture?: string; info?: InfoInput }[];
}

/** Where an opening is defined: a level's own list, or a façade entry shared by levels. */
export type OpeningSource = { kind: "level"; index: number } | { kind: "facade"; index: number };

export interface Opening {
  id: string;
  source: OpeningSource;
  room: string;
  side: Side;
  at: number;
  width: number;
  type: OpeningType;
  sill: number;
  height: number;
  style: OpeningStyle;
  hinge: "left" | "right";
  swing: "in" | "out";
  /** Split windows: metres from the sill to the bar. */
  split: number;
  /** Triangle windows: where the tip is along the width (0 … 1). */
  tip: number;
  /** How it is dressed (see OpeningInput). */
  design?: string;
  color?: string;
  head?: string;
  shutters?: string;
  cover?: string;
  coverStyle?: CoverStyle;
  contact?: string;
  tilt?: string;
  lock?: string;
  blind?: string;
  blindStyle?: BlindStyle;
  info?: InfoInput;
}

/** A roof part as drawn: its polygon in plan coordinates and everything filled in. */
export interface RoofPart {
  id: string;
  polygon: Vec2[];
  shape: "gable" | "hip" | "shed" | "flat";
  /** Ridge direction in degrees from the plan's x axis (0: left–right, 90: up–down). */
  angle: number;
  pitch: number;
  overhang: number;
  offset: number;
  high: Side;
  finish: string;
  dormers: Required<DormerInput>[];
  windows: House["roof"]["windows"];
  furniture: Room["furniture"];
}

export interface Level {
  id: string;
  kind: "floor" | "roof";
  /** A roof level's parts (empty for floors). */
  roofs: RoofPart[];
  floorId?: string;
  name: string;
  /** The name on its button (default: its full one). */
  displayName?: string;
  index: number;
  elevation: number;
  height: number;
  slab: number;
  /** The outside walls' centre line. */
  outline: Vec2[];
  /** The outside walls' outer face (the outline out by half of each wall). */
  outer: Vec2[];
  /**
   * Buildings standing on their own on this level (a shed, a detached garage), with
   * `outline: auto`: each one's outline (wall centres), and its outer face.
   */
  annexes: Vec2[][];
  annexesOuter: Vec2[][];
  /** Each one's roof and walls (same order). */
  annexBuildings: Building[];
  partyWalls: Side[];
  rooms: Room[];
  openings: Opening[];
  /** Boundaries between two rooms that are open (no wall), optionally one side only. */
  openBoundaries: { between: [string, string]; side?: Side; along?: [Vec2, Vec2] }[];
  /** Free-standing walls. */
  freeWalls: { a: Vec2; b: Vec2; thickness?: number }[];
  /** Free-standing railings (galleries, stair edges). */
  railings: { a: Vec2; b: Vec2; style: "glass" | "metal" | "wood" }[];
  /** Walls between two rooms with their own thickness, optionally one side only. */
  thickBoundaries: { between: [string, string]; side?: Side; along?: [Vec2, Vec2]; thickness: number }[];
}

export interface Vertical {
  id: string;
  kind: "stairs" | "shaft";
  /** A card of some rooms: only its flight (the floor it leads to isn't shown), or only its hole up there with the railing round it. */
  part?: "flight" | "hole";
  /** Steps within one level: the floor they stand on (metres from the level's) and how high they climb (0: nowhere). */
  within?: { base: number; rise: number };
  steps?: number;
  polygon: Vec2[];
  from: number;
  to: number;
  /** In flights (turning `turns` quarter turns), a spiral, or curved. */
  shape: "straight" | "spiral" | "curved";
  turns: number;
  up: Side;
  start: Side;
  entry: number;
  railing?: "glass" | "metal" | "wood";
  treads?: "open" | "solid";
  turn?: "landing" | "winders";
  stringers?: "sides" | "centre" | "none";
  finish?: string;
}

export interface House {
  id: string;
  name: string;
  /** The text on the button for the whole house (default: "All floors"). */
  displayName?: string;
  pieces?: PieceInput[];
  walls: WallThickness;
  levels: Level[];
  vertical: Vertical[];
  roof: Required<Omit<RoofInput, "dormers" | "windows" | "high">> & { high: Side; dormers: Required<DormerInput>[]; windows: (Required<Omit<RoofWindowInput, "cover" | "contact">> & { cover?: string; contact?: string })[] };
  energy: Energy[];
  invertedCovers: string[];
  facade?: string;
  robots: Robot[];
  sections: Section[];
  north: number;
  weather?: string;
  snowDepth?: string;
}

export interface Robot {
  /** Index into the input list (for the editor). */
  index: number;
  entity: string;
  kind: "vacuum" | "lawn_mower";
  name?: string;
  levelIndex: number;
  dock: Vec2;
  position?: { entity: string; attribute?: string; service?: string; points: [Vec2, Vec2][] };
  map?: { entity: string; size: Vec2; origin: Vec2; scale: number; rotation: number };
}

export interface Energy {
  kind: EnergyKind;
  id: string;
  /** Index (`index`) of the item its flow line goes to, or null (the hub itself). */
  to: number | null;
  /** Index into the input list (for the editor). */
  index: number;
  levelIndex: number | null;
  at: Vec2 | null;
  power?: string;
  soc?: string;
  name?: string;
  roof: Side;
  details: { entity: string; name?: string }[];
}

export interface Issue {
  severity: "error" | "warning";
  /** Dotted path into the input, e.g. `levels.ground.rooms.kitchen`. */
  path: string;
  message: string;
}
