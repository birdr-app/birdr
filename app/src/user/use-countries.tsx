import {useEffect, useState} from "react";
import { useCachedState } from '../core/home-cache';
import { apiUrl } from "../api/baseUrl"

export interface Country {
  code: string
  name: string
  parent?: string | null
  kind?: string
  hemisphere?: string
}

export const UseCountries = () => {
  const [countries, setCountries] = useCachedState<Country[]>('countries', [])
  useEffect(() => {
    const fetchCountries = async () => {
      try {
        const response: Response = await fetch(apiUrl('/api/countries/'));
        const data: any = await response.json();
        
        if (Array.isArray(data)) {
          setCountries(data);
        } else {
          console.error('Unexpected response format:', data);
        }
      } catch (error) {
        console.error('Error fetching countries:', error);
      }
    };

    fetchCountries();
  }, []) // Only run once on mount


  return {
    countries,
  }
}

