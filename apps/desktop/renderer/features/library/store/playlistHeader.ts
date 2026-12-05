import {create} from "zustand";
export const usePlaylistHeader=create<{item:null|{id:string;title:string;cover:string;playing:boolean;toggle:()=>void}}>(()=>({item:null}));
