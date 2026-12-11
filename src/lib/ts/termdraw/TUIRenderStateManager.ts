import * as ansicodes from './ansi.ts';

export type TUIRenderer = (writer:WritableStreamDefaultWriter) => Promise<unknown>;

const textEncoder = new TextEncoder();

export default class TUIRenderStateManager {
	#redrawTimeout : ReturnType<typeof setTimeout>|undefined = undefined;
	#out : WritableStreamDefaultWriter;
	#writeProm : Promise<unknown> = Promise.resolve();
	#renderer : TUIRenderer;
	#state : "off"|"starting"|"on"|"stopping" = "off";
	
	constructor(
		out:WritableStreamDefaultWriter,
		renderer: TUIRenderer
	) {
		this.#state = "off";
		this.#out = out;
		this.#renderer = renderer;
	}
	
	get state() : "off"|"starting"|"on"|"stopping" {
		return this.#state;
	}
	
	#write(stuff:string|Uint8Array) : Promise<unknown> {
		if( typeof(stuff) == "string" ) {
			stuff = textEncoder.encode(stuff);
		}
		return this.#writeProm = this.#writeProm.then(
			() => this.#out.write(stuff)
		);
	}
	
	async draw() {
		if( this.#state != "on" ) return;
		await this.#out;
		await this.#renderer(this.#out);
	}
	
	async enterTui() {
		if( this.#state != "off" ) throw new Error(`Can't start canvas; state = ${this.#state}`);
		this.#state = "starting";
		await this.#write(ansicodes.USE_SECONDARY_BUFFER + ansicodes.HIDE_CURSOR);
		this.#state = "on";
		this.requestRedraw();
	}
	async exitTui() {
		if( this.#redrawTimeout ) clearTimeout(this.#redrawTimeout);
		if( this.#state != "on" ) throw new Error(`Can't exit canvas; state = ${this.#state}`);
		this.#state = "stopping";
		await this.#write(ansicodes.USE_PRIMARY_BUFFER + ansicodes.SHOW_CURSOR + "\n");
		this.#state = "off";
	}
	
	requestRedraw() {
		if( this.#redrawTimeout != undefined ) return;
		this.#redrawTimeout = setTimeout(async () => {
			try {
				// TODO: I think there is a race condition here.
				// If requestRedraw() is called before draw finishes,
				// the request gets lost.
				// Write a unit test to fix it.
				await this.draw();
			} finally {
				this.#redrawTimeout = undefined;
			}
		}, 5); // Or 0, but 5 for extra debounciness
	}
}
